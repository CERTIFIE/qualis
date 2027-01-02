// How passwords, tokens and codes are made, checked and logged.
import type { Node } from "web-tree-sitter";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, namedChildrenOf, operatorOf } from "../../syntax.js";
import { define } from "../define.js";
import {
  callOf,
  constantName,
  insertedInto,
  isKernelCall,
  isText,
  keyOf,
  literalText,
  option,
  pairsOf,
  positional,
  unwrap,
} from "../expressions.js";
import { isFromRequest } from "./request.js";

const isNone = (node: Node) => /^["':]?none["']?$/i.test(node.text);

/** What is missing in a call that reads a JWT. */
function jwtProblem(node: Node): string | undefined {
  const { receiver, name, args } = callOf(node);
  const [, key, verify] = positional(args);

  if (constantName(receiver) !== "JWT" || name !== "decode") {
    return undefined;
  }

  if (verify?.type === "false") {
    return "With false the signature is not checked.";
  }

  const algorithms = [option(args, "algorithm"), option(args, "algorithms")].flatMap((value) => value ?? []);

  if (algorithms.some((value) => contains(value, (n) => n.namedChildCount <= 1 && isNone(n)))) {
    return "The algorithm none accepts tokens without a signature.";
  }

  if (key?.type === "nil") {
    return "Without a key the signature is not checked.";
  }

  return option(args, "verify_expiration")?.type === "false" ? "This accepts tokens that have expired." : undefined;
}

export const unverifiedJwt: Rule = {
  definition: define("unverified-jwt", {
    name: "The signature and the expiry of a JWT should be checked",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description:
      "Reports `JWT.decode` with `false`, with the algorithm `none`, without a key or with `verify_expiration: false`.",
    rationale:
      "Anybody can write a token. Only the signature says that it comes from you and was not changed, and the expiry limits the damage of a stolen one (CWE-347).",
    noncompliantExample: "user = JWT.decode(token, nil, false)",
    compliantExample: 'user = JWT.decode(token, key, true, algorithm: "HS256")',
    references: [REF.rfc8725, REF.cwe347],
  }),
  visit(node, ctx) {
    const problem = node.type === "call" ? jwtProblem(node) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

/** `rand(9)`, `Random.rand`, `Random.new.bytes(8)`, `letters.sample(8)`. */
function isPredictable(node: Node): boolean {
  const call = callOf(node);
  const { receiver, name = "", args } = call;

  if (name === "rand" && isKernelCall(call)) {
    return node.type === "call" || node.parent?.type !== "call";
  }

  if (name === "sample" || name === "shuffle") {
    return receiver !== null && option(args, "random") === undefined;
  }

  return /^(rand|bytes|random_number)$/.test(name) && receiver !== null && /^(::)?Random\b/.test(receiver.text);
}

/** The name of what a value is for: the variable, the key or the method that returns it. */
function purposeOf(node: Node): string {
  for (let n = node.parent; n; n = n.parent) {
    const left = n.type === "assignment" || n.type === "operator_assignment" ? n.childForFieldName("left") : null;

    if (left) {
      return left.type === "call" ? (callOf(left).name ?? "") : left.text.replace(/^@+/, "");
    }

    if (n.type === "pair") {
      return keyOf(n) ?? "";
    }

    if (n.type === "method" || n.type === "singleton_method") {
      return n.childForFieldName("name")?.text ?? "";
    }
  }

  return "";
}

export const predictableSecret: Rule = {
  definition: define("predictable-secret", {
    name: "Tokens and codes should come from a secure random generator",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 15,
    description:
      "Reports `rand`, `Random`, `sample` and `shuffle` used for a variable, a key or a method whose name speaks of a token, a password, a code to verify or a salt.",
    rationale:
      "These methods are made to be fast, not secret: from a few values the next ones can be calculated (CWE-338). Use `SecureRandom`.",
    noncompliantExample: "reset_token = rand(1_000_000).to_s",
    compliantExample: "reset_token = SecureRandom.hex(16)",
    references: [REF.rubySecureRandom, REF.cwe338],
  }),
  visit(node, ctx) {
    const isCall = node.type === "call" || (node.type === "identifier" && node.text === "rand");

    if (isCall && isPredictable(node) && Credentials.isUnguessableName(purposeOf(node))) {
      ctx.report(node, "These values can be predicted; use SecureRandom.");
    }
  },
};

/** The rounds PBKDF2 needs at least; the advice of OWASP is higher, and depends on the hash. */
const MIN_ITERATIONS = 100_000;
const MIN_BCRYPT_COST = 10;

const numberOf = (node: Node | undefined): number | undefined =>
  node?.type === "integer" ? Number(node.text.replaceAll("_", "")) : undefined;

const showsPassword = (node: Node) =>
  contains(node, (n) => n.type === "identifier" && Credentials.isPasswordName(n.text));

/** What is weak in the way a call protects a password. */
function weakHashing(node: Node): string | undefined {
  const { receiver, name = "", args } = callOf(node);
  const owner = constantName(receiver) ?? "";

  if (/^(OpenSSL::)?Digest(::|$)/.test(owner) && name.endsWith("digest")) {
    return args.some(showsPassword)
      ? "A fast hash does not protect a password; use bcrypt, scrypt or Argon2."
      : undefined;
  }

  const isPbkdf2 = name.startsWith("pbkdf2_hmac");
  const iterations = isPbkdf2 ? numberOf(option(args, "iterations") ?? positional(args)[2]) : undefined;

  if (iterations !== undefined && iterations < MIN_ITERATIONS) {
    return `${iterations} iterations are too few; OWASP advises 600000 with SHA-256.`;
  }

  const cost = owner === "BCrypt::Password" && name === "create" ? numberOf(option(args, "cost")) : undefined;

  return cost !== undefined && cost < MIN_BCRYPT_COST ? `A cost of ${cost} is too low; use 10 or more.` : undefined;
}

export const weakPasswordHash: Rule = {
  definition: define("weak-password-hash", {
    name: "Passwords should be protected by a slow hash",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 60,
    description:
      "Reports passwords given to a general hash such as SHA-256, PBKDF2 with less than 100000 iterations and bcrypt with a cost under 10.",
    rationale:
      "A graphics card tries billions of SHA-256 hashes a second, so a stolen table of passwords is soon read (CWE-916). scrypt, Argon2 and bcrypt are slow on purpose.",
    noncompliantExample: "stored = Digest::SHA256.hexdigest(password)",
    compliantExample: "stored = BCrypt::Password.create(password)",
    references: [REF.owaspPasswords, REF.cwe916],
  }),
  visit(node, ctx) {
    const problem = node.type === "call" ? weakHashing(node) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

const SIGNATURE =
  /(signature|hmac|secret|api_?key|(access|auth|api|csrf|xsrf|secret|reset|expected|provided|valid)_?token)$/i;

/** The name of a compared value: also of `params[:signature]` and `request.headers["X-Signature"]`. */
function comparedName(node: Node): string {
  const n = unwrap(node);

  if (n.type === "element_reference") {
    const [, key] = namedChildrenOf(n);

    return key?.type === "simple_symbol" ? key.text.slice(1) : ((key && literalText(key)) ?? "");
  }

  const { name = "", args } = callOf(n);
  const [key] = name === "fetch" ? args : [];

  // `ENV.fetch("API_TOKEN")`.
  if (key) {
    return literalText(key) ?? "";
  }

  return n.type === "identifier" || n.type === "call" ? name : n.text;
}

const COMPARED = new Set(["identifier", "instance_variable", "call", "element_reference", "constant"]);

export const timingUnsafeComparison: Rule = {
  definition: define("timing-unsafe-comparison", {
    name: "Secrets should be compared in constant time",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports `==` and `!=` between two values when the name of one says it is a signature, a key or a token.",
    rationale:
      "The comparison stops at the first different character, so its time tells how many were right, and a secret can be guessed one character at a time (CWE-208). Use `OpenSSL.secure_compare` or `ActiveSupport::SecurityUtils.secure_compare`.",
    noncompliantExample: "head :unauthorized if signature != expected",
    compliantExample: "head :unauthorized unless OpenSSL.secure_compare(signature, expected)",
    references: [REF.rubySecureCompare, REF.cwe208],
  }),
  visit(node, ctx) {
    const values = node.type === "binary" && ["==", "!="].includes(operatorOf(node) ?? "") ? namedChildrenOf(node) : [];

    if (
      values.length === 2 &&
      values.every((value) => COMPARED.has(unwrap(value).type)) &&
      values.some((value) => SIGNATURE.test(comparedName(value)))
    ) {
      ctx.report(node, "Compare secrets with OpenSSL.secure_compare: the time of this comparison tells them.");
    }
  },
};

const LEVELS = /^(debug|info|warn|error|fatal|unknown|add)$/;
const PRINTS = /^(puts|print|p|pp)$/;

/** What a call writes in the log. */
function logged(node: Node): Node[] {
  const call = callOf(node);
  const { receiver, name = "", args } = call;
  const isLogger = receiver !== null && /(^|\.|@|_|::)(logger|log)$/i.test(receiver.text);

  return (isLogger && LEVELS.test(name)) || (PRINTS.test(name) && isKernelCall(call)) ? args : [];
}

/** The secrets an argument shows as they are: `password`, `"#{user.password}"`, `password: password`. */
function secretsIn(node: Node, ctx: RuleContext): Node[] {
  const n = unwrap(node);

  if (isText(n, ctx)) {
    return insertedInto(n, ctx).flatMap((inserted) => secretsIn(inserted, ctx));
  }

  const pairs = pairsOf([n]);

  if (pairs.length > 0) {
    return pairs.flatMap((pair) => pair.childForFieldName("value") ?? []).flatMap((value) => secretsIn(value, ctx));
  }

  const isShown = COMPARED.has(n.type) && callOf(n).args.length === 0;

  return isShown && Credentials.isSecretName(comparedName(n).replace(/^@+/, "")) ? [n] : [];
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
    noncompliantExample: 'logger.info("Login of #{user.name} with #{password}")',
    compliantExample: 'logger.info("Login of #{user.name}")',
    references: [REF.owaspLogging, REF.cwe532],
  }),
  visit(node, ctx) {
    for (const secret of node.type === "call" ? logged(node).flatMap((arg) => secretsIn(arg, ctx)) : []) {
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
      "A value with a line break adds lines that look like real ones, and can hide an attack or mislead who reads the log (CWE-117). Write the value with `inspect`, which shows the line breaks as `\\n`.",
    noncompliantExample: 'logger.info("User #{params[:user]}")',
    compliantExample: 'logger.info("User #{params[:user].inspect}")',
    references: [REF.owaspLogging, REF.cwe117],
  }),
  visit(node, ctx) {
    for (const text of node.type === "call" ? logged(node) : []) {
      if (isText(text, ctx) && isFromRequest(text, ctx)) {
        ctx.report(text, "Write this text of the request with inspect, which shows its line breaks.");
      }
    }
  },
};
