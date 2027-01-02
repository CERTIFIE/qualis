// The headers a server adds to its answers to protect the pages.
import ts from "typescript";
import { HEADER_RULES, HttpHeaders, type HeaderProblems, type HeaderRuleId } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import { knownString } from "../callees.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isAssignment, propertyNameText, simpleName, stringValue } from "../expressions.js";
import { containsNode, methodCall } from "../values.js";
import { helmetFindings, type HeaderFinding } from "./helmet.js";
import { isTrue, optionOf } from "./options.js";
import { bare } from "./request.js";

const SETTERS = new Set(["setHeader", "header", "set", "append", "appendHeader"]);
const REMOVERS = new Set(["removeHeader", "remove", "delete"]);

/** A value written in the code, also as a list of parts: `["default-src 'self'", "img-src *"].join("; ")`. */
function textOf(node: ts.Expression | undefined, ctx: RuleContext): string | undefined {
  const e = node && bare(node);
  const join = e && methodCall(e);
  const list = join?.name === "join" ? bare(join.object) : undefined;

  if (!join || !list || !ts.isArrayLiteralExpression(list)) {
    return knownString(e, ctx);
  }

  const parts = list.elements.map((part) => knownString(part, ctx));

  return parts.includes(undefined) ? undefined : parts.join(stringValue(join.args[0]) ?? ",");
}

/** The name and the value of a header, in the forms servers write them. */
function pairOf(node: ts.Node): [name: ts.Expression | undefined, value: ts.Expression | undefined] {
  if (ts.isPropertyAssignment(node)) {
    return [ts.isStringLiteral(node.name) ? node.name : undefined, node.initializer];
  }

  // `headers["X-Frame-Options"] = "DENY"`.
  if (isAssignment(node)) {
    return [ts.isElementAccessExpression(node.left) ? node.left.argumentExpression : undefined, node.right];
  }

  // `{ key: "X-Frame-Options", value: "DENY" }`, the form of `next.config.js` and of some hosting services.
  if (ts.isObjectLiteralExpression(node)) {
    return [optionOf(node, "key"), optionOf(node, "value")];
  }

  // `<meta httpEquiv="Content-Security-Policy" content="…">`.
  if (ts.isJsxAttributes(node)) {
    return [attributeOf(node, "httpEquiv"), attributeOf(node, "content")];
  }

  const call = methodCall(node);

  return call && SETTERS.has(call.name) ? [call.args[0], call.args[1]] : [undefined, undefined];
}

function attributeOf(attributes: ts.JsxAttributes, name: string): ts.Expression | undefined {
  const found = attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === name);
  const value = found && ts.isJsxAttribute(found) ? found.initializer : undefined;

  if (value && ts.isJsxExpression(value)) {
    return value.expression;
  }

  return value && ts.isStringLiteral(value) ? value : undefined;
}

/** Whether the file sets `frame-ancestors`, which takes the place of X-Frame-Options. */
const setsAncestors = (ctx: RuleContext) => /frame-?ancestors/i.test(ctx.sf.text);

function removedHeader(node: ts.Node, ctx: RuleContext): HeaderProblems {
  const call = methodCall(node);
  const name = call && REMOVERS.has(call.name) ? stringValue(call.args[0]) : undefined;

  return name === undefined || (name.toLowerCase() === "x-frame-options" && setsAncestors(ctx))
    ? {}
    : HttpHeaders.removed(name);
}

/** `referrerPolicy: "unsafe-url"` of `fetch()`, and the same attribute in the markup. */
function referrerOption(node: ts.Node): HeaderProblems {
  const isOption = ts.isPropertyAssignment(node) && propertyNameText(node.name) === "referrerPolicy";
  const isAttribute = ts.isJsxAttribute(node) && node.name.getText() === "referrerPolicy";
  const value = isOption || isAttribute ? node.initializer : undefined;

  return value && ts.isStringLiteralLike(value) ? HttpHeaders.written("Referrer-Policy", value.text) : {};
}

/** The settings that send X-Powered-By: `app.enable("x-powered-by")`, and `poweredByHeader: true` of Next.js. */
function turnsOnSignature(node: ts.Node): boolean {
  const call = methodCall(node);
  const isSetting = stringValue(call?.args[0])?.toLowerCase() === "x-powered-by";
  const isOption = ts.isPropertyAssignment(node) && propertyNameText(node.name) === "poweredByHeader";

  return (
    (isSetting && (call?.name === "enable" || (call?.name === "set" && isTrue(call.args[1])))) ||
    (isOption && isTrue(node.initializer))
  );
}

/** The code that can name a header. */
const PLACES = new Set([
  ts.SyntaxKind.CallExpression,
  ts.SyntaxKind.PropertyAssignment,
  ts.SyntaxKind.BinaryExpression,
  ts.SyntaxKind.ObjectLiteralExpression,
  ts.SyntaxKind.JsxAttributes,
  ts.SyntaxKind.JsxAttribute,
]);

/** Everything wrong with the headers that a node sets or takes away. */
function findingsOf(node: ts.Node, ctx: RuleContext): HeaderFinding[] {
  if (!PLACES.has(node.kind)) {
    return [];
  }

  const [name, value] = pairOf(node);
  const header = stringValue(name);
  const text = header !== undefined && HttpHeaders.isKnown(header) ? textOf(value, ctx) : undefined;

  if (header !== undefined && text !== undefined) {
    return [{ node, problems: HttpHeaders.written(header, text) }];
  }

  if (turnsOnSignature(node)) {
    return [{ node, problems: HttpHeaders.written("X-Powered-By", "on") }];
  }

  const fromHelmet = ts.isCallExpression(node) ? helmetFindings(node, ctx) : [];

  return [...fromHelmet, { node, problems: removedHeader(node, ctx) }, { node, problems: referrerOption(node) }];
}

/** The examples of each rule about the value of a header. */
const EXAMPLES: Readonly<Partial<Record<HeaderRuleId, [noncompliant: string, compliant: string]>>> = {
  "weak-content-policy": [
    "res.setHeader('Content-Security-Policy', \"default-src 'self'; script-src 'self' 'unsafe-inline'\");",
    "res.setHeader('Content-Security-Policy', \"default-src 'self'; script-src 'self'\");",
  ],
  "weak-transport-security": [
    "import helmet from 'helmet';\napp.use(helmet({ strictTransportSecurity: { maxAge: 3600 } }));",
    "import helmet from 'helmet';\napp.use(helmet({ strictTransportSecurity: { maxAge: 31_536_000 } }));",
  ],
  "open-framing": [
    "res.setHeader('X-Frame-Options', 'ALLOWALL');",
    "res.setHeader('X-Frame-Options', 'DENY');\nres.setHeader('Content-Security-Policy', \"frame-ancestors 'none'\");",
  ],
  "content-type-guessing": [
    "import helmet from 'helmet';\napp.use(helmet({ xContentTypeOptions: false }));",
    "import helmet from 'helmet';\napp.use(helmet());",
  ],
  "leaky-referrer": [
    "res.setHeader('Referrer-Policy', 'unsafe-url');",
    "res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');",
  ],
  "old-xss-filter": ["res.setHeader('X-XSS-Protection', '1; mode=block');", "res.setHeader('X-XSS-Protection', '0');"],
  "server-disclosure": ["res.setHeader('X-Powered-By', 'Shop 2.1');", "app.disable('x-powered-by');"],
};

/** The rules about the value of one header. */
export const HEADER_VALUES: Rule[] = (Object.keys(EXAMPLES) as HeaderRuleId[]).map((id) => {
  const [noncompliantExample, compliantExample] = EXAMPLES[id] ?? [];

  return {
    definition: define(id, { ...HEADER_RULES[id], noncompliantExample, compliantExample }),
    visit(node, ctx) {
      for (const { node: place, problems } of findingsOf(node, ctx)) {
        const message = problems[id];

        if (message !== undefined) {
          ctx.report(place, message);
        }
      }
    },
  };
});

export const crossSiteCookie: Rule = {
  definition: define("cross-site-cookie", {
    ...HEADER_RULES["cross-site-cookie"],
    noncompliantExample: "res.cookie('session', id, { httpOnly: true, secure: true, sameSite: 'none' });",
    compliantExample: "res.cookie('session', id, { httpOnly: true, secure: true, sameSite: 'lax' });",
  }),
  visit(node, ctx) {
    const isOption = ts.isPropertyAssignment(node) && propertyNameText(node.name)?.toLowerCase() === "samesite";
    const value = isOption ? stringValue(bare(node.initializer)) : undefined;
    const isText = ts.isStringLiteralLike(node) && /;\s*samesite=none\b/i.test(node.text);

    if (value?.toLowerCase() === "none" || isText) {
      ctx.report(node, "Every site can send requests with this cookie; check that it is needed, or use Lax.");
    }
  },
};

const IDENTITY = /^(user|currentUser|session|auth|userId)$/;

/** Whether some code reads who sent the request, or gives them a session. */
const knowsUser = (body: ts.Node) =>
  containsNode(body, (node) => {
    const isField =
      ts.isPropertyAccessExpression(node) &&
      IDENTITY.test(node.name.text) &&
      /^(req|request|ctx|context|locals|state)$/.test(simpleName(node.expression) ?? "");

    return isField || methodCall(node)?.name === "cookie";
  });

export const sharedPrivatePage: Rule = {
  definition: define("shared-private-page", {
    ...HEADER_RULES["shared-private-page"],
    noncompliantExample:
      "app.get('/me', (req, res) => { res.set('Cache-Control', 'public, max-age=600'); res.json(req.user); });",
    compliantExample:
      "app.get('/me', (req, res) => { res.set('Cache-Control', 'private, max-age=600'); res.json(req.user); });",
  }),
  visit(node, ctx) {
    const [name, value] = pairOf(node);

    if (stringValue(name)?.toLowerCase() !== "cache-control" || !HttpHeaders.isShared(textOf(value, ctx) ?? "")) {
      return;
    }

    const body = ts.findAncestor(node, ts.isFunctionLike);

    if (body && knowsUser(body)) {
      ctx.report(node, "A proxy can give this answer, made for one user, to another; use private or no-store.");
    }
  },
};

/** The module of the function that makes a middleware: `express-session` of `app.use(session({ … }))`. */
function middlewareOf(call: ts.CallExpression, ctx: RuleContext): { module: string; member: string } | undefined {
  const made = call.arguments.map(bare).find(ts.isCallExpression);
  const callee = made && bare(made.expression);

  if (callee && ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    return { module: ctx.imports.get(callee.expression.text)?.module ?? "", member: callee.name.text };
  }

  return callee && ts.isIdentifier(callee) ? ctx.imports.get(callee.text) : undefined;
}

export const sessionOnStaticFiles: Rule = {
  definition: define("session-on-static-files", {
    name: "Files for everybody should be served before the session starts",
    type: "vulnerability",
    severity: "minor",
    tags: ["http-headers"],
    effortMinutes: 5,
    description: "Reports `express.static()` added after `express-session` or `cookie-session`.",
    rationale:
      "The answers with images and scripts then carry the cookie of the session too. A cache that keeps them can hand that cookie to another visitor, who enters with the session of the first (CWE-524), and each file costs a read of the session.",
    noncompliantExample:
      "import express from 'express';\nimport session from 'express-session';\nconst app = express();\napp.use(session({ secret }));\napp.use(express.static('public'));",
    compliantExample:
      "import express from 'express';\nimport session from 'express-session';\nconst app = express();\napp.use(express.static('public'));\napp.use(session({ secret }));",
    references: [REF.expressStatic, REF.cwe524],
  }),
  check(ctx) {
    const started = new Set<string>();
    const visit = (node: ts.Node): void => {
      const call = methodCall(node);

      if (call?.name === "use" && ts.isCallExpression(node)) {
        const app = call.object.getText(ctx.sf);
        const made = middlewareOf(node, ctx);

        if (made?.module === "express-session" || made?.module === "cookie-session") {
          started.add(app);
        } else if (made?.module === "express" && made.member === "static" && started.has(app)) {
          ctx.report(node, "These files are sent with the cookie of the session; serve them before it starts.");
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(ctx.sf);
  },
};

const SERVERS = new Set(["express", "koa", "fastify"]);
/** The headers a page should have, with what shows in the file that they are set. */
const EXPECTED: [name: string, isSet: RegExp][] = [
  ["Content-Security-Policy", /content-security-policy/i],
  ["Strict-Transport-Security", /strict-transport-security/i],
  ["X-Frame-Options", /x-frame-options|frame-?ancestors/i],
  ["X-Content-Type-Options", /x-content-type-options/i],
];

/** Whether a call makes the application of a server. */
export function isServer(node: ts.Node, ctx: RuleContext): boolean {
  const isMade = ts.isCallExpression(node) || ts.isNewExpression(node);
  const made = isMade && ts.isIdentifier(node.expression) ? ctx.imports.get(node.expression.text) : undefined;

  return made !== undefined && SERVERS.has(made.module) && /^(default|\*|fastify)$/.test(made.member);
}

export const missingSecurityHeaders: Rule = {
  definition: define("missing-security-headers", {
    name: "A server should send the headers that protect its pages",
    type: "security-hotspot",
    severity: "minor",
    tags: ["http-headers"],
    enabledByDefault: false,
    effortMinutes: 30,
    description:
      "Reports the file that creates an application of Express, Koa or Fastify without Helmet and without one of these headers: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`.",
    rationale:
      "Without them a browser runs the scripts an attacker manages to write in a page, shows the page inside other sites and goes back to HTTP. Often a proxy or another file adds them, and this rule cannot see it: for this reason it is off by default.",
    noncompliantExample: "import express from 'express';\nconst app = express();\napp.listen(3000);",
    compliantExample:
      "import express from 'express';\nimport helmet from 'helmet';\nconst app = express();\napp.use(helmet());\napp.listen(3000);",
    references: [REF.owaspHeaders, REF.cwe693],
  }),
  visit(node, ctx) {
    if (!isServer(node, ctx) || [...ctx.imports.values()].some(({ module }) => /helmet/.test(module))) {
      return;
    }

    const missing = EXPECTED.filter(([, isSet]) => !isSet.test(ctx.sf.text)).map(([name]) => name);

    if (missing.length > 0) {
      ctx.report(node, `This application does not set ${missing.join(", ")}; add them here or check the proxy.`);
    }
  },
};
