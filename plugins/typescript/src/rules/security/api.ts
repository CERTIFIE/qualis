// The functions a server offers to the pages and to other programs.
import ts from "typescript";
import { API_RULES } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { definitionsOf } from "../dataflow.js";
import { define } from "../define.js";
import { propertyNameText, simpleName, stringValue } from "../expressions.js";
import { bindingOf } from "../scopes.js";
import { containsNode, methodCall, usesName } from "../values.js";
import { isServer } from "./headers.js";
import { isTrue, objectOf, optionOf } from "./options.js";
import { bare, isFromRequest } from "./request.js";
import { asksWho, looksAtUser, routeOf, type Route } from "./routes.js";

const CHANGES = new Set(["post", "put", "patch", "delete"]);
/** The addresses used before signing in, and the ones other programs call with a signature. */
const ENTRANCES = /log-?(in|out)|sign-?(in|up|out)|regist|forgot|reset|refresh|token|hook|callback|health|contact/i;

/** The application of a server that this file creates: what protects a router can be in another file. */
function isOwnServer(server: ts.Expression, ctx: RuleContext): boolean {
  const declaration = ts.isIdentifier(server) ? bindingOf(server, ctx) : undefined;
  const made = declaration && ts.isVariableDeclaration(declaration) ? declaration.initializer : undefined;

  return made !== undefined && isServer(bare(made), ctx);
}

const missingAuthorization: Rule = {
  definition: define("missing-authorization", {
    name: "Who can change the data should be reviewed",
    type: "security-hotspot",
    severity: "major",
    tags: ["api"],
    effortMinutes: 15,
    description:
      "Reports the addresses of Express, Koa and Fastify that answer to POST, PUT, PATCH or DELETE when nothing in the file asks who the user is.",
    rationale:
      "An address without authorization can be called by anybody who knows it (CWE-862). Add a middleware that asks for a user before the function.",
    exceptions:
      "Routers, which another file can protect, and the addresses used to sign in or called by webhooks are ignored.",
    noncompliantExample:
      "import express from 'express';\nconst app = express();\napp.delete('/orders/:id', async (req, res) => { await orders.remove(req.params.id); });",
    compliantExample:
      "import express from 'express';\nconst app = express();\napp.delete('/orders/:id', requireUser, async (req, res) => { await orders.remove(req.params.id); });",
    references: [REF.owaspFunctionLevel, REF.cwe862],
  }),
  visit(node, ctx) {
    const route = routeOf(node);

    if (!route || !CHANGES.has(route.method) || ENTRANCES.test(route.path) || !isOwnServer(route.server, ctx)) {
      return;
    }

    if (!asksWho(route, ctx) && !(route.handler && looksAtUser(route.handler))) {
      ctx.report(route.call, "Nothing says who can call this address; add a middleware that asks for a user.");
    }
  },
};

const READS = /^(find(ById\w*|ByPk|One\w*|Unique\w*|First\w*)|(delete|update)(One)?|destroy)$/;

/** The query of a route that looks for an object with the identifier of the address. */
function objectQuery({ path, handler }: Route): ts.CallExpression | undefined {
  let found: ts.CallExpression | undefined;
  const isIdentifier = (node: ts.Node) =>
    ts.isPropertyAccessExpression(node) && simpleName(node.expression) === "params";

  if (handler && path.includes(":")) {
    containsNode(handler, (node) => {
      const call = methodCall(node);

      if (
        call &&
        ts.isCallExpression(node) &&
        READS.test(call.name) &&
        call.args.some((a) => containsNode(a, isIdentifier))
      ) {
        found ??= node;
      }

      return found !== undefined;
    });
  }

  return found;
}

const uncheckedObject: Rule = {
  definition: define("unchecked-object-access", {
    ...API_RULES["unchecked-object-access"],
    noncompliantExample:
      "app.get('/orders/:id', requireUser, async (req, res) => { res.json(await Order.findById(req.params.id)); });",
    compliantExample:
      "app.get('/orders/:id', requireUser, async (req, res) => { res.json(await Order.findOne({ _id: req.params.id, owner: req.user.id })); });",
  }),
  visit(node, ctx) {
    const route = routeOf(node);
    const query = route && objectQuery(route);

    if (!route?.handler || !query || looksAtUser(route.handler) || !asksWho(route, ctx)) {
      return;
    }

    // An address for who manages the site is open to all the objects.
    if (
      !/admin|permission|role|owner|authoriz/i.test(route.path + route.middleware.map((m) => m.getText()).join(" "))
    ) {
      ctx.report(
        query,
        "Every user who signed in can ask for the objects of the others; check who this one belongs to.",
      );
    }
  },
};

const WRITES = /^(create|insert\w*|update\w*|findByIdAndUpdate|findOneAndUpdate|upsert|assign|set|values)$/;

const isBody = (node: ts.Expression) => {
  const e = bare(node);

  return (
    ts.isPropertyAccessExpression(e) && e.name.text === "body" && /^(req|request)$/.test(simpleName(e.expression) ?? "")
  );
};

/** Whether a value is the whole body of the request: `req.body`, `{ data: req.body }`, `{ ...req.body }`. */
function holdsBody(value: ts.Expression): boolean {
  if (!ts.isObjectLiteralExpression(value)) {
    return isBody(value);
  }

  return value.properties.some((property) => {
    if (ts.isSpreadAssignment(property)) {
      return isBody(property.expression);
    }

    const isData = ts.isPropertyAssignment(property) && /^(data|\$set)$/.test(propertyNameText(property.name) ?? "");

    return isData && holdsBody(property.initializer);
  });
}

/** Whether the function, or what runs before it, looks at the fields of the body. */
function checksBody(node: ts.Node): boolean {
  const scope = ts.findAncestor(node, ts.isFunctionLike);
  const around = scope && ts.isCallExpression(scope.parent) ? scope.parent : scope;

  return /valid|schema|parse|pick|sanit|permit|whitelist|allow/i.test((around ?? node).getText());
}

const overposting: Rule = {
  definition: define("overposting", {
    name: "The body of a request should not be saved as it is",
    type: "vulnerability",
    severity: "major",
    tags: ["api"],
    effortMinutes: 30,
    description:
      "Reports the whole body of the request given to a method that saves, such as `create()`, `updateOne()` and `Object.assign()`, when nothing looks at its fields.",
    rationale:
      "The client can also send the fields that the form does not show, such as the role or the price, and they are saved (CWE-915). Take only the fields to change, or check the body with a schema that refuses the others.",
    noncompliantExample: "app.post('/users', requireUser, async (req, res) => { await User.create(req.body); });",
    compliantExample:
      "app.post('/users', requireUser, async (req, res) => { const { name, email } = req.body; await User.create({ name, email }); });",
    references: [REF.owaspProperty, REF.owaspMassAssignment, REF.cwe915],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isSaved = call !== undefined && WRITES.test(call.name);
    // `new User(req.body)` of Mongoose.
    const isMade = ts.isNewExpression(node) && /^[A-Z]/.test(simpleName(node.expression) ?? "");
    const given = isMade ? (node.arguments ?? []) : [];
    const body = (isSaved ? call.args : given).find(holdsBody);

    if (body && !checksBody(node)) {
      ctx.report(body, "The client can fill every field; take from the body only the ones to change.");
    }
  },
};

/** What a variable that is set once holds. */
function valueOf(node: ts.Expression, ctx: RuleContext): ts.Expression {
  const e = bare(node);
  const declaration = ts.isIdentifier(e) ? bindingOf(e, ctx) : undefined;
  const values = declaration && ts.isVariableDeclaration(declaration) ? definitionsOf(declaration, ctx) : [];

  return values.length === 1 && values[0] ? bare(values[0].value) : e;
}

const COMPARES = new Set([
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
]);

/** Whether the function gives a maximum to a number: `Math.min(n, 100)`, `if (n > 100)`. */
function isLimited(size: ts.Expression, value: ts.Expression): boolean {
  const scope = ts.findAncestor(size, ts.isFunctionLike);
  const name = simpleName(size) ?? "";
  const isCompared = (node: ts.Node) =>
    ts.isBinaryExpression(node) && COMPARES.has(node.operatorToken.kind) && usesName(node, name);

  return (
    /\bmin\(|clamp|limit\w*\(/i.test(value.getText()) ||
    (name !== "" && scope !== undefined && containsNode(scope, isCompared))
  );
}

/** The number of rows a query asks for: `.limit(n)`, `{ take: n }`. */
function pageSize(node: ts.Node): ts.Expression | undefined {
  const call = methodCall(node);

  if (call && /^(limit|take)$/.test(call.name)) {
    return call.args[0];
  }

  const isOption = ts.isPropertyAssignment(node) && /^(limit|take)$/.test(propertyNameText(node.name) ?? "");

  return isOption ? node.initializer : undefined;
}

const unboundedPage: Rule = {
  definition: define("unbounded-page-size", {
    ...API_RULES["unbounded-page-size"],
    noncompliantExample:
      "app.get('/orders', async (req, res) => { res.json(await Order.find().limit(Number(req.query.size))); });",
    compliantExample:
      "app.get('/orders', async (req, res) => { res.json(await Order.find().limit(Math.min(Number(req.query.size), 100))); });",
  }),
  visit(node, ctx) {
    const size = pageSize(node);
    const value = size && valueOf(size, ctx);

    if (!size || !value || isLimited(size, value)) {
      return;
    }

    if (containsNode(value, (n) => ts.isPropertyAccessExpression(n) && isFromRequest(n, ctx))) {
      ctx.report(size, "The client can ask for every row; use the smaller of this number and a limit of yours.");
    }
  },
};

const LIMITS = /limit|throttl|slow-?down|brute|captcha|lockout|attempts/i;

const unlimitedLogin: Rule = {
  definition: define("login-without-limit", {
    ...API_RULES["login-without-limit"],
    noncompliantExample: "app.post('/login', async (req, res) => { res.json(await signIn(req.body)); });",
    compliantExample:
      "app.post('/login', rateLimit({ max: 5 }), async (req, res) => { res.json(await signIn(req.body)); });",
  }),
  visit(node, ctx) {
    const route = routeOf(node);

    if (
      route?.method === "post" &&
      /\/(log-?in|sign-?in|authenticate|otp|2fa|(reset|forgot)-?password)$/i.test(route.path) &&
      !LIMITS.test(ctx.sf.text)
    ) {
      ctx.report(route.call, "Nothing here limits the attempts; add a limit, or check that the proxy has one.");
    }
  },
};

const DATABASE =
  /^((delete|insert|update)(One|Many)|findByIdAnd\w+|findOneAnd\w+|destroy|bulkCreate|create|update|delete|upsert|save|remove)$/;

const changeOnGet: Rule = {
  definition: define("change-on-get", {
    ...API_RULES["change-on-get"],
    noncompliantExample:
      "app.get('/orders/:id/delete', async (req, res) => { await Order.deleteOne({ id: req.params.id }); res.redirect('/orders'); });",
    compliantExample:
      "app.post('/orders/:id/delete', async (req, res) => { await Order.deleteOne({ id: req.params.id }); res.redirect('/orders'); });",
  }),
  visit(node, ctx) {
    const route = routeOf(node);

    if (route?.method !== "get" || !route.handler || ENTRANCES.test(route.path)) {
      return;
    }

    // Only what is awaited: `cache.delete(key)` changes nothing in the database.
    const isChange = (n: ts.Node) =>
      ts.isAwaitExpression(n) && DATABASE.test(methodCall(bare(n.expression))?.name ?? "");

    if (containsNode(route.handler, isChange)) {
      ctx.report(route.call, "A link in another site is enough to start this change; answer to POST or DELETE.");
    }
  },
};

const unverifiedWebhook: Rule = {
  definition: define("unverified-webhook", {
    ...API_RULES["unverified-webhook"],
    noncompliantExample:
      "app.post('/webhooks/payments', async (req, res) => { await orders.markPaid(req.body.order); res.end(); });",
    compliantExample:
      "app.post('/webhooks/payments', async (req, res) => { verifySignature(req); await orders.markPaid(req.body.order); res.end(); });",
  }),
  visit(node, ctx) {
    const route = routeOf(node);
    const code = route?.handler ? route.call : ctx.sf;

    if (
      route?.method === "post" &&
      /hook/i.test(route.path) &&
      !/signature|verif|hmac|constructEvent|secret|timingSafe/i.test(code.getText(ctx.sf))
    ) {
      ctx.report(route.call, "Everybody can call this address; check the signature of the message.");
    }
  },
};

const KEYS = /^(api[-_]?key|access[-_]?token|client[-_]?secret|secret|password|pwd)$/i;

const keyInAddress: Rule = {
  definition: define("key-in-address", {
    ...API_RULES["key-in-address"],
    noncompliantExample: "app.use((req, res, next) => { check(req.query.api_key); next(); });",
    compliantExample: "app.use((req, res, next) => { check(req.headers.authorization); next(); });",
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isQuery = (e: ts.Expression) =>
      simpleName(e) === "query" && ts.isPropertyAccessExpression(e) && isFromRequest(e, ctx);
    const name = ts.isElementAccessExpression(node) ? stringValue(node.argumentExpression) : undefined;
    const isRead =
      (ts.isPropertyAccessExpression(node) && KEYS.test(node.name.text) && isQuery(node.expression)) ||
      (ts.isElementAccessExpression(node) && KEYS.test(name ?? "") && isQuery(node.expression)) ||
      (call?.name === "get" &&
        simpleName(call.object) === "searchParams" &&
        KEYS.test(stringValue(call.args[0]) ?? ""));

    if (isRead) {
      ctx.report(node, "The address stays in the logs; receive this in the Authorization header or in the body.");
    }
  },
};

const isConditional = (node: ts.Node) =>
  ts.findAncestor(node, (n) => ts.isIfStatement(n) || ts.isConditionalExpression(n)) !== undefined;

const exposedDocs: Rule = {
  definition: define("exposed-api-docs", {
    ...API_RULES["exposed-api-docs"],
    noncompliantExample:
      "import swaggerUi from 'swagger-ui-express';\napp.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));",
    compliantExample:
      "import swaggerUi from 'swagger-ui-express';\nif (process.env.NODE_ENV !== 'production') { app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec)); }",
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isPage = (arg: ts.Expression) =>
      ts.isPropertyAccessExpression(arg) &&
      arg.name.text === "serve" &&
      ctx.imports.get(simpleName(arg.expression) ?? "")?.module === "swagger-ui-express";

    if (
      call?.name === "use" &&
      call.args.some(isPage) &&
      !isConditional(node) &&
      !/auth|admin/i.test(node.getText(ctx.sf))
    ) {
      ctx.report(node, "Everybody can read the description of this API; check that it is meant for others.");
    }
  },
};

const GRAPHQL = /^(ApolloServer|createYoga|graphqlHTTP|createHandler|mercurius)$/;

const openGraphql: Rule = {
  definition: define("open-graphql", {
    name: "The tools of GraphQL for developers should be reviewed",
    type: "security-hotspot",
    severity: "minor",
    tags: ["api"],
    effortMinutes: 10,
    description:
      "Reports `introspection`, `playground` and `graphiql` always on, and `csrfPrevention: false`, in the servers of GraphQL.",
    rationale:
      "Introspection gives the whole schema to who asks, also the fields that no page uses (CWE-200), and the console lets them try it. Turn them on only in development, unless the API is offered to others.",
    noncompliantExample:
      "import { ApolloServer } from '@apollo/server';\nconst server = new ApolloServer({ schema, introspection: true });",
    compliantExample:
      "import { ApolloServer } from '@apollo/server';\nconst server = new ApolloServer({ schema, introspection: isDevelopment });",
    references: [REF.owaspGraphql, REF.cwe200],
  }),
  visit(node, ctx) {
    const isMade = ts.isNewExpression(node) || ts.isCallExpression(node);
    const options =
      isMade && GRAPHQL.test(simpleName(node.expression) ?? "") ? objectOf(node.arguments?.[0], ctx) : undefined;

    for (const property of options?.properties ?? []) {
      const name = property.name && propertyNameText(property.name);
      const isOpen = /^(introspection|playground|graphiql)$/.test(name ?? "") && isTrue(optionOf(options, name ?? ""));
      const isForgeable = name === "csrfPrevention" && optionOf(options, name)?.kind === ts.SyntaxKind.FalseKeyword;

      if (isOpen || isForgeable) {
        ctx.report(property, "This is open to everybody in every environment; check that it is meant.");
      }
    }
  },
};

/** The rules about the functions of a server. */
export const API: Rule[] = [
  missingAuthorization,
  uncheckedObject,
  overposting,
  unboundedPage,
  unlimitedLogin,
  changeOnGet,
  unverifiedWebhook,
  keyInAddress,
  exposedDocs,
  openGraphql,
];
