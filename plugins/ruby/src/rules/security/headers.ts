// The headers a server adds to its answers to protect the pages.
import type { Node } from "web-tree-sitter";
import { HEADER_RULES, HttpHeaders, type HeaderProblems, type HeaderRuleId } from "@qualis/plugin-api";
import type { Rule } from "../../rule.js";
import { contains, METHODS } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, literalText, option } from "../expressions.js";
import { entryOf } from "./answers.js";

/** The settings of the gem secure_headers, by the header they set. */
const SETTINGS: Readonly<Record<string, string>> = {
  csp: "Content-Security-Policy",
  hsts: "Strict-Transport-Security",
  x_frame_options: "X-Frame-Options",
  x_content_type_options: "X-Content-Type-Options",
  x_xss_protection: "X-XSS-Protection",
  referrer_policy: "Referrer-Policy",
};

/** The directives of the policy of Rails that matter here: `policy.script_src :self, :https`. */
const DIRECTIVES = new Set(["script_src", "default_src", "frame_ancestors"]);
/** The symbols that Rails writes in another way in the header. */
const SOURCES: Readonly<Record<string, string>> = {
  self: "'self'",
  unsafe_eval: "'unsafe-eval'",
  unsafe_inline: "'unsafe-inline'",
  strict_dynamic: "'strict-dynamic'",
  none: "'none'",
  http: "http:",
  https: "https:",
  data: "data:",
};

/** Whether the file sets `frame-ancestors`, which takes the place of X-Frame-Options. */
const setsAncestors = (node: Node) => /frame[-_]ancestors/i.test(node.tree.rootNode.text);

/** `policy.script_src :self, :unsafe_inline`. */
function policyProblems(node: Node): HeaderProblems {
  const { receiver, name = "", args } = callOf(node);

  if (!DIRECTIVES.has(name) || receiver === null) {
    return {};
  }

  // With a generator of nonces Rails adds one to these sources.
  const nonce = /content_security_policy_nonce_generator/.test(node.tree.rootNode.text) ? "'nonce-generated'" : "";
  const sources = args.map((arg) => {
    const symbol = arg.type === "simple_symbol" ? arg.text.slice(1) : "";

    return Object.hasOwn(SOURCES, symbol) ? SOURCES[symbol] : (literalText(arg) ?? "");
  });

  return HttpHeaders.written("Content-Security-Policy", `${name.replace("_", "-")} ${sources.join(" ")} ${nonce}`);
}

const SECONDS: Readonly<Record<string, number>> = {
  hour: 3600,
  day: 86_400,
  week: 604_800,
  month: 2_629_746,
  year: 31_556_952,
};

/** The seconds of `3600` and of `30.days`. */
function secondsOf(node: Node): number | undefined {
  if (node.type === "integer") {
    return Number(node.text.replaceAll("_", ""));
  }

  const { receiver, name = "" } = node.type === "call" ? callOf(node) : { receiver: null };
  const unit = SECONDS[name.replace(/s$/, "")];

  return receiver?.type === "integer" && unit !== undefined ? Number(receiver.text) * unit : undefined;
}

/** `config.ssl_options = { hsts: { expires: 1.day } }`. */
function transportProblems(options: Node): HeaderProblems {
  const given = option([options], "hsts");
  const expires = given && option([given], "expires");
  const seconds = expires && secondsOf(expires);

  if (given?.type === "false") {
    return HttpHeaders.removed("Strict-Transport-Security");
  }

  return seconds === undefined ? {} : HttpHeaders.written("Strict-Transport-Security", `max-age=${seconds}`);
}

/** What is wrong with `config.x = value`. */
function settingProblems(node: Node): HeaderProblems {
  const left = node.childForFieldName("left");
  const value = node.childForFieldName("right");
  const { receiver, name = "" } = left?.type === "call" ? callOf(left) : { receiver: null };

  if (!value || receiver === null) {
    return {};
  }

  if (name === "ssl_options") {
    return transportProblems(value);
  }

  const header = Object.hasOwn(SETTINGS, name) ? (SETTINGS[name] ?? "") : "";

  return value.text.endsWith("OPT_OUT")
    ? HttpHeaders.removed(header)
    : HttpHeaders.written(header, literalText(value) ?? "");
}

/** What is wrong with a call: `headers.delete "X-Frame-Options"`, `content_security_policy false`. */
function callProblems(node: Node): HeaderProblems {
  const { receiver, name, args } = callOf(node);
  const [first] = args;

  if (name === "content_security_policy" && receiver === null && first?.type === "false") {
    return HttpHeaders.removed("Content-Security-Policy");
  }

  const isRemoved = name === "delete" && receiver?.text.endsWith("headers") === true;
  const header = isRemoved && first ? literalText(first) : undefined;

  if (header !== undefined) {
    return header.toLowerCase() === "x-frame-options" && setsAncestors(node) ? {} : HttpHeaders.removed(header);
  }

  return policyProblems(node);
}

/** Everything wrong with the header that a node sets or takes away. */
function problemsOf(node: Node): HeaderProblems {
  if (node.type === "call") {
    return callProblems(node);
  }

  const entry = node.type === "pair" || node.type === "assignment" ? entryOf(node) : undefined;
  const value = entry && literalText(entry.value);

  if (entry && value !== undefined) {
    return HttpHeaders.written(entry.key, value);
  }

  return node.type === "assignment" ? settingProblems(node) : {};
}

/** The examples of each rule about the value of a header. */
const EXAMPLES: Readonly<Partial<Record<HeaderRuleId, [noncompliant: string, compliant: string]>>> = {
  "weak-content-policy": [
    "config.content_security_policy do |policy|\n  policy.default_src :self\n  policy.script_src :self, :unsafe_inline\nend",
    "config.content_security_policy do |policy|\n  policy.default_src :self\n  policy.script_src :self\nend",
  ],
  "weak-transport-security": [
    "config.ssl_options = { hsts: { expires: 1.day } }",
    "config.ssl_options = { hsts: { expires: 1.year } }",
  ],
  "open-framing": ['response.headers["X-Frame-Options"] = "ALLOWALL"', 'response.headers["X-Frame-Options"] = "DENY"'],
  "content-type-guessing": [
    'response.headers.delete("X-Content-Type-Options")',
    'response.headers["X-Content-Type-Options"] = "nosniff"',
  ],
  "leaky-referrer": [
    'response.headers["Referrer-Policy"] = "unsafe-url"',
    'response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"',
  ],
  "old-xss-filter": [
    'config.action_dispatch.default_headers.merge!("X-XSS-Protection" => "1; mode=block")',
    'config.action_dispatch.default_headers.merge!("X-XSS-Protection" => "0")',
  ],
  "server-disclosure": ['response.headers["X-Powered-By"] = "Shop 2.1"', 'response.headers.delete("X-Powered-By")'],
};

/** The rules about the value of one header. */
export const HEADER_VALUES: Rule[] = (Object.keys(EXAMPLES) as HeaderRuleId[]).map((id) => {
  const [noncompliantExample, compliantExample] = EXAMPLES[id] ?? [];

  return {
    definition: define(id, { ...HEADER_RULES[id], noncompliantExample, compliantExample }),
    visit(node, ctx) {
      const message = problemsOf(node)[id];

      if (message !== undefined) {
        ctx.report(node, message);
      }
    },
  };
});

export const crossSiteCookie: Rule = {
  definition: define("cross-site-cookie", {
    ...HEADER_RULES["cross-site-cookie"],
    noncompliantExample: "cookies[:auth_token] = { value: token, httponly: true, secure: true, same_site: :none }",
    compliantExample: "cookies[:auth_token] = { value: token, httponly: true, secure: true, same_site: :lax }",
  }),
  visit(node, ctx) {
    const entry = node.type === "pair" ? entryOf(node) : undefined;
    const left = node.type === "assignment" ? node.childForFieldName("left") : null;
    const isSetting = left?.type === "call" && callOf(left).name === "cookies_same_site_protection";
    const entryValue = entry?.key === "same_site" ? entry.value : undefined;
    const value = isSetting ? node.childForFieldName("right") : entryValue;

    if (/^(:|["'])none\b/i.test(value?.text ?? "")) {
      ctx.report(node, "Every site can send requests with this cookie; check that it is needed, or use Lax.");
    }
  },
};

const IDENTITY = /^(current_user|session|cookies|current_account)$/;

/** The method around a node, when it reads who sent the request. */
function readsUser(node: Node): boolean {
  let n = node.parent;

  while (n && !METHODS.has(n.type)) {
    n = n.parent;
  }

  return n !== null && contains(n, (inside) => inside.type === "identifier" && IDENTITY.test(inside.text));
}

export const sharedPrivatePage: Rule = {
  definition: define("shared-private-page", {
    ...HEADER_RULES["shared-private-page"],
    noncompliantExample: "def show\n  expires_in 10.minutes, public: true\n  render json: current_user\nend",
    compliantExample: "def show\n  expires_in 10.minutes\n  render json: current_user\nend",
  }),
  visit(node, ctx) {
    const { name, args } = node.type === "call" ? callOf(node) : { name: undefined, args: [] };
    const isOption = /^(expires_in|http_cache_forever)$/.test(name ?? "") && option(args, "public")?.type === "true";
    const entry = node.type === "assignment" ? entryOf(node) : undefined;
    const isHeader =
      entry?.key.toLowerCase() === "cache-control" && HttpHeaders.isShared(literalText(entry.value) ?? "");

    if ((isOption || isHeader) && readsUser(node)) {
      ctx.report(node, "A proxy can give this answer, made for one user, to another; use private or no-store.");
    }
  },
};
