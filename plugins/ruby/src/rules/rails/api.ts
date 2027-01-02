// The functions a Rails application offers to the pages and to other programs.
import type { Node } from "web-tree-sitter";
import { API_RULES } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule } from "../../rule.js";
import { contains, namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, constantName, isUserInput, literalText, option } from "../expressions.js";

/** The nearest class around a node. */
function classAround(node: Node): Node | undefined {
  let n = node.parent;

  while (n && n.type !== "class") {
    n = n.parent;
  }

  return n ?? undefined;
}

const nameOf = (declaration: Node | undefined) => declaration?.childForFieldName("name")?.text ?? "";

/** The methods of a class, those of its inner classes left out. */
const methodsOf = (declaration: Node) =>
  namedChildrenOf(declaration.childForFieldName("body")).filter((child) => child.type === "method");

/** `Order.find(params[:id])`, `Order.find_by(id: params[:id])`. */
function readsByIdentifier(node: Node): boolean {
  const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
  const given = /^find_by!?$/.test(name ?? "") ? option(args, "id") : args[0];

  return constantName(receiver) !== undefined && /^find(_by!?)?$/.test(name ?? "") && !!given && isUserInput(given);
}

const ASKS = /before_action[ (]+:\w*(authenticate|require|login|signed)/;
const DECIDES = /authorize|polic(y|ies)|\bcan\?|current_\w+|owner|admin|tenant|load_resource|accessible_by/i;

const uncheckedObject: Rule = {
  definition: define("rails-unchecked-object-access", {
    ...API_RULES["unchecked-object-access"],
    tags: ["rails", "api"],
    noncompliantExample:
      "class OrdersController < ApplicationController\n  before_action :authenticate_user!\n  def show\n    render json: Order.find(params[:id])\n  end\nend",
    compliantExample:
      "class OrdersController < ApplicationController\n  before_action :authenticate_user!\n  def show\n    render json: current_user.orders.find(params[:id])\n  end\nend",
  }),
  visit(node, ctx) {
    const owner = readsByIdentifier(node) ? classAround(node) : undefined;

    if (owner && nameOf(owner).endsWith("Controller") && ASKS.test(owner.text) && !DECIDES.test(owner.text)) {
      ctx.report(
        node,
        "Every user who signed in can ask for the objects of the others; look for this one among theirs.",
      );
    }
  },
};

const isLimit = /\.(min|clamp)\b/;

const unboundedPage: Rule = {
  definition: define("rails-unbounded-page-size", {
    ...API_RULES["unbounded-page-size"],
    tags: ["rails", "api", "denial-of-service"],
    noncompliantExample: "orders = Order.limit(params[:size])",
    compliantExample: "orders = Order.limit([params[:size].to_i, 100].min)",
  }),
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
    const given = name === "paginate" ? option(args, "per_page") : args[0];
    const isSize = receiver !== null && /^(limit|per|paginate)$/.test(name ?? "");

    if (isSize && given && contains(given, isUserInput) && !isLimit.test(given.text)) {
      ctx.report(given, "The client can ask for every row; use the smaller of this number and a limit of yours.");
    }
  },
};

const unlimitedLogin: Rule = {
  definition: define("rails-login-without-limit", {
    ...API_RULES["login-without-limit"],
    tags: ["rails", "api", "brute-force"],
    noncompliantExample:
      "class SessionsController < ApplicationController\n  def create\n    user = User.find_by(email: params[:email])\n    sign_in(user) if user&.authenticate(params[:password])\n  end\nend",
    compliantExample:
      "class SessionsController < ApplicationController\n  rate_limit to: 10, within: 3.minutes, only: :create\n  def create\n    user = User.find_by(email: params[:email])\n    sign_in(user) if user&.authenticate(params[:password])\n  end\nend",
    references: [...API_RULES["login-without-limit"].references, REF.railsRateLimit],
  }),
  visit(node, ctx) {
    const { receiver, name } = node.type === "call" ? callOf(node) : { receiver: null, name: "" };
    const isCheck = receiver !== null && /^(authenticate|authenticate_by|valid_password\?)$/.test(name ?? "");
    const owner = isCheck ? classAround(node) : undefined;

    if (nameOf(owner).endsWith("Controller") && !/rate_limit|throttl|attempts|lock|captcha/i.test(owner?.text ?? "")) {
      ctx.report(
        node,
        "Nothing here limits the attempts; add rate_limit, or check that Rack::Attack or the proxy does it.",
      );
    }
  },
};

const changeOnGet: Rule = {
  definition: define("rails-change-on-get", {
    ...API_RULES["change-on-get"],
    tags: ["rails", "api", "csrf"],
    description: "Reports routes that answer to GET with the actions `create`, `update` or `destroy`.",
    noncompliantExample: 'get "/orders/:id/delete", to: "orders#destroy"',
    compliantExample: 'delete "/orders/:id", to: "orders#destroy"',
  }),
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
    const verbs = option(args, "via")?.text ?? "";
    const answersGet = receiver === null && (name === "get" || (name === "match" && /\b(get|all)\b/.test(verbs)));
    const target = option(args, "to");

    if (answersGet && target && /#(create|update|destroy|delete)$/.test(literalText(target) ?? "")) {
      ctx.report(node, "A link in another site is enough to start this change; answer to POST or DELETE.");
    }
  },
};

const unverifiedWebhook: Rule = {
  definition: define("rails-unverified-webhook", {
    ...API_RULES["unverified-webhook"],
    tags: ["rails", "api"],
    noncompliantExample:
      "class WebhooksController < ApplicationController\n  def create\n    Order.find(params[:order]).paid!\n  end\nend",
    compliantExample:
      "class WebhooksController < ApplicationController\n  before_action :verify_signature\n  def create\n    Order.find(params[:order]).paid!\n  end\nend",
  }),
  visit(node, ctx) {
    const name = node.type === "class" ? node.childForFieldName("name") : null;
    const isWebhook = name !== null && /hooks?Controller$/i.test(name.text);

    if (
      isWebhook &&
      methodsOf(node).length > 0 &&
      !/signature|verif|hmac|secret|secure_compare|construct_event|authenticate/i.test(node.text)
    ) {
      ctx.report(name, "Everybody can call this controller; check the signature of the message.");
    }
  },
};

/** The rules about the functions of a Rails application. */
export const API: Rule[] = [uncheckedObject, unboundedPage, unlimitedLogin, changeOnGet, unverifiedWebhook];
