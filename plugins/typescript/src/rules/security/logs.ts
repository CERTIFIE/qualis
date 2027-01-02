// What the program writes in its log.
import ts from "typescript";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule } from "../context.js";
import { define } from "../define.js";
import { simpleName } from "../expressions.js";
import { methodCall } from "../values.js";
import { bare, isFromRequest } from "./request.js";

/** The functions that write in the log: `console.log`, `logger.info`, `this.log.error`. */
const LOGGER = /^(console|log|logger|winston|pino)$/i;
const LEVELS = new Set("log info warn error debug trace fatal verbose silly http".split(" "));

/** What a call writes in the log. */
function logged(node: ts.Node): readonly ts.Expression[] {
  const call = methodCall(node);

  return call && LEVELS.has(call.name) && LOGGER.test(simpleName(bare(call.object)) ?? "") ? call.args : [];
}

/** The secrets an argument shows as they are: `password`, `` `${user.password}` ``, `{ password }`. */
function secretsIn(node: ts.Node): ts.Expression[] {
  if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) {
    return Credentials.isSecretName(simpleName(node) ?? "") ? [node] : [];
  }

  if (ts.isShorthandPropertyAssignment(node)) {
    return secretsIn(node.name);
  }

  const isOpen =
    ts.isTemplateExpression(node) ||
    ts.isTemplateSpan(node) ||
    ts.isObjectLiteralExpression(node) ||
    ts.isBinaryExpression(node) ||
    ts.isParenthesizedExpression(node);

  // A call can hide the secret, and a comparison or a condition does not show it.
  const children: ts.Node[] = [];

  if (ts.isPropertyAssignment(node)) {
    children.push(node.initializer);
  } else if (isOpen) {
    ts.forEachChild(node, (child) => void children.push(child));
  }

  return children.flatMap(secretsIn);
}

export const loggedSecret: Rule = {
  definition: define("logged-secret", {
    name: "Passwords and tokens should not be written in the log",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 15,
    description: "Reports variables whose name says they hold a password, a key or a token, given to a logger.",
    rationale:
      "Logs are copied, kept for a long time and read by many people and services. A secret written there is no longer secret (CWE-532).",
    noncompliantExample: `logger.info(\`Login of \${user.name} with \${password}\`);`,
    compliantExample: `logger.info(\`Login of \${user.name}\`);`,
    references: [REF.owaspLogging, REF.cwe532],
  }),
  visit(node, ctx) {
    for (const secret of logged(node).flatMap(secretsIn)) {
      ctx.report(secret, "Do not write this secret in the log.");
    }
  },
};

export const logInjection: Rule = {
  definition: define("log-injection", {
    name: "Texts of the request should be cleaned before they go in the log",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description: "Reports texts built with something of the request and written in the log.",
    rationale:
      "A value with a line break adds lines that look like real ones, and can hide an attack or mislead who reads the log (CWE-117). Remove the line breaks, or give the value to the logger as a field of an object.",
    noncompliantExample: "app.get('/', (req, res) => { console.log('User ' + req.query.user); });",
    compliantExample: "app.get('/', (req, res) => { console.log('User', { user: req.query.user }); });",
    references: [REF.owaspLogging, REF.cwe117],
  }),
  visit(node, ctx) {
    for (const text of logged(node)) {
      if (isFromRequest(text, ctx)) {
        ctx.report(text, "Remove the line breaks from this text of the request, or log it as a field of an object.");
      }
    }
  },
};
