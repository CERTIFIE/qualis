// The addresses a server answers to: `app.get("/orders/:id", requireUser, (req, res) => …)`.
import ts from "typescript";
import type { RuleContext } from "../context.js";
import { containsNode, methodCall } from "../values.js";
import { bare } from "./request.js";

export interface Route {
  call: ts.CallExpression;
  /** `app` of `app.get(…)`. */
  server: ts.Expression;
  method: string;
  path: string;
  /** What runs before the function that answers. */
  middleware: readonly ts.Expression[];
  /** The function that answers, when it is written there. */
  handler: ts.ArrowFunction | ts.FunctionExpression | undefined;
}

const METHODS = new Set(["get", "post", "put", "patch", "delete", "all"]);
const SERVERS = /(app|router|routes?|server|api|fastify)$/i;

/** The text of an address; what is inserted into it counts as a parameter. */
function pathOf(node: ts.Expression): string | undefined {
  if (ts.isStringLiteralLike(node)) {
    return node.text;
  }

  return ts.isTemplateExpression(node)
    ? node.head.text + node.templateSpans.map((span) => `:x${span.literal.text}`).join("")
    : undefined;
}

export function routeOf(node: ts.Node): Route | undefined {
  const call = methodCall(node);

  if (!call || !ts.isCallExpression(node) || !METHODS.has(call.name) || call.args.length < 2) {
    return undefined;
  }

  const [first, ...others] = call.args;
  const path = first && pathOf(first);
  const last = others.at(-1);
  const isServer = ts.isIdentifier(call.object) && SERVERS.test(call.object.text);

  if (!isServer || path === undefined || !/^[/*]/.test(path) || !last) {
    return undefined;
  }

  const answer = bare(last);

  return {
    call: node,
    server: call.object,
    method: call.name,
    path,
    middleware: others.slice(0, -1),
    handler: ts.isArrowFunction(answer) || ts.isFunctionExpression(answer) ? answer : undefined,
  };
}

const ASKS =
  /auth|log_?in|signed|jwt|passport|session|protect|guard|permission|role|admin|token|secure|acl|user|apikey/i;

const asks = (node: ts.Expression) => ASKS.test(node.getText());

/** Whether something before the function asks who the user is: next to the route, or for the whole file. */
export function asksWho({ middleware }: Route, ctx: RuleContext): boolean {
  return (
    middleware.some(asks) ||
    containsNode(ctx.sf, (node) => {
      const call = methodCall(node);

      return call !== undefined && /^(use|addHook|register|onRequest)$/.test(call.name) && call.args.some(asks);
    })
  );
}

const IDENTITY = /^(user|userId|currentUser|session|auth|locals|state|account|tenant|tenantId|owner|ownerId)$/;
const DECIDES = /authoriz|permission|owner|^can[A-Z]|ability|policy|forbid|currentUser|getSession/;

/** Whether some code looks at who the user is, or asks whether they may. */
export const looksAtUser = (code: ts.Node) =>
  containsNode(code, (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      return IDENTITY.test(node.name.text) || DECIDES.test(node.name.text);
    }

    return ts.isIdentifier(node) && DECIDES.test(node.text);
  });
