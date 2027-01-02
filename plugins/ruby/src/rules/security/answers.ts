// What a server answers: headers, cookies and errors.
import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, namedChildrenOf, sameNode } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, keyOf, literalText, option, pairsOf } from "../expressions.js";

const ORIGIN_HEADER = "access-control-allow-origin";

/** The name that a symbol or a text says. */
const nameIn = (key: Node) => (key.type === "simple_symbol" ? key.text.slice(1) : (literalText(key) ?? ""));

/** The key and the value of `headers["A"] = "b"` and of `"A" => "b"`. */
export function entryOf(node: Node): { object: Node | undefined; key: string; value: Node } | undefined {
  if (node.type === "pair") {
    const value = node.childForFieldName("value");

    return value ? { object: undefined, key: keyOf(node) ?? "", value } : undefined;
  }

  const left = node.type === "assignment" ? node.childForFieldName("left") : null;
  const value = node.childForFieldName("right");
  const [object, key] = left?.type === "element_reference" ? namedChildrenOf(left) : [];

  return object && key && value ? { object, key: nameIn(key), value } : undefined;
}

/** `request.headers["Origin"]`: whoever asks is accepted. */
const repeatsOrigin = (value: Node) =>
  /^request\.(headers|env)\[["'](HTTP_)?ORIGIN["']\]$|^request\.origin$/i.test(value.text);

export const openCors: Rule = {
  definition: define("open-cors", {
    name: "Letting every site read the answers should be reviewed",
    type: "security-hotspot",
    severity: "major",
    effortMinutes: 15,
    description: "Reports the CORS header or option that accepts every origin.",
    rationale:
      "Any site can then read the answers of this server from the browser of its visitors. It is right for public data, and a leak for the data of a signed-in user or of an internal network (CWE-942).",
    noncompliantExample: 'allow { origins "*" }',
    compliantExample: 'allow { origins "https://shop.example.com" }',
    references: [REF.mdnCors, REF.cwe942],
  }),
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
    const isOption = name === "origins" && receiver === null && args.some((arg) => literalText(arg) === "*");
    const entry = entryOf(node);

    const isHeader = entry?.key.toLowerCase() === ORIGIN_HEADER;

    if (isOption || (isHeader && (literalText(entry.value) === "*" || repeatsOrigin(entry.value)))) {
      ctx.report(node, "Every site can read these answers; check that the data is public, or list the sites.");
    }
  },
};

const SESSION_COOKIE = /sess|^sid$|token|auth|jwt|login/i;
const FLAGS = [
  ["httponly", "HttpOnly"],
  ["secure", "Secure"],
] as const;

/** The flags that a cookie with these options does not have. */
const missingFlags = (options: readonly Node[], isSession: boolean) =>
  FLAGS.filter(([name]) => {
    const value = option(options, name);

    return value?.type === "false" || (isSession && value === undefined);
  }).map(([, flag]) => flag);

/** The flags missing in `cookies[:a] = { … }` and in `session_store :cookie_store, …`. */
function weakFlags(node: Node): string[] {
  const entry = node.type === "assignment" ? entryOf(node) : undefined;

  if (entry?.object && /^cookies\b/.test(entry.object.text)) {
    const isHash = entry.value.type === "hash";
    const isSession = SESSION_COOKIE.test(entry.key);

    return missingFlags(isHash ? [entry.value] : [], isSession);
  }

  const { name, args } = node.type === "call" ? callOf(node) : { name: "", args: [] };

  // Rails sets HttpOnly by itself on the cookie of the session: only what is written as false counts.
  return name === "session_store" ? missingFlags(pairsOf(args), false) : [];
}

export const insecureCookie: Rule = {
  definition: define("insecure-cookie", {
    name: "Session cookies should have the HttpOnly and Secure flags",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description:
      "Reports cookies with `httponly` or `secure` set to `false`, and cookies whose name says they hold a session or a token without these options.",
    rationale:
      "Without `HttpOnly` any script of the page can read the cookie (CWE-1004); without `Secure` the browser also sends it in clear (CWE-614). Who has the cookie has the session.",
    noncompliantExample: "cookies[:auth_token] = user.token",
    compliantExample: "cookies[:auth_token] = { value: user.token, httponly: true, secure: true }",
    references: [REF.railsCookies, REF.cwe614, REF.cwe1004],
  }),
  visit(node, ctx) {
    const flags = weakFlags(node);

    if (flags.length > 0) {
      ctx.report(node, `Set ${flags.join(" and ")} on this cookie.`);
    }
  },
};

/** The name an exception has in the nearest `rescue`. */
function rescuedName(node: Node): string | undefined {
  for (let n = node.parent; n && n.type !== "method"; n = n.parent) {
    const variable = n.type === "rescue" ? n.childForFieldName("variable") : null;

    if (variable) {
      return namedChildrenOf(variable)[0]?.text;
    }
  }

  return undefined;
}

/** Whether an answer holds the lines of the stack or the whole exception. */
const showsException = (answer: Node, rescued: string | undefined) =>
  contains(answer, (n) => {
    if (n.type === "call") {
      return /^(backtrace|full_message)$/.test(callOf(n).name ?? "");
    }

    const parent = n.parent;
    const isReceiver = parent?.type === "call" && sameNode(parent.childForFieldName("receiver"), n);

    return n.type === "identifier" && n.text === rescued && !isReceiver;
  });

/** Whether the production environment shows its errors to everybody. */
function showsErrors(node: Node, ctx: RuleContext): boolean {
  const left = node.type === "assignment" ? node.childForFieldName("left") : null;
  const isSetting = left?.type === "call" && callOf(left).name === "consider_all_requests_local";

  return isSetting && node.childForFieldName("right")?.type === "true" && /(^|\/)production\.rb$/.test(ctx.path);
}

export const exposedError: Rule = {
  definition: define("exposed-error", {
    name: "The details of an error should not be sent to the client",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports `render` with the stack or the whole object of an exception, and `consider_all_requests_local = true` in production.",
    rationale:
      "The stack shows paths, versions and queries that help to prepare an attack (CWE-209). Write the details in the log and send a general message.",
    noncompliantExample: "begin\n  save\nrescue StandardError => e\n  render json: { error: e.backtrace }\nend",
    compliantExample:
      'begin\n  save\nrescue StandardError => e\n  logger.error(e)\n  render json: { error: "Not saved" }\nend',
    references: [REF.owaspErrors, REF.cwe209],
  }),
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
    const answer =
      name === "render" && receiver === null ? args.find((arg) => showsException(arg, rescuedName(node))) : undefined;

    if (answer) {
      ctx.report(answer, "This sends the details of the error to the client; log them and send a general message.");
    } else if (showsErrors(node, ctx)) {
      ctx.report(node, "This setting shows the stack to everybody; use it only in development.");
    }
  },
};
