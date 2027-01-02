// How passwords, tokens and codes are made, kept, compared and logged.
import type { Node } from "web-tree-sitter";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, namedChildrenOf, operatorOf } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, literalText, simpleName } from "../expressions.js";
import { bare, isDeclaredAs, isFromRequest, memberOf, nameOf } from "./request.js";

const isGenerator = (node: Node, ctx: RuleContext): boolean => {
  const e = bare(node);

  if (e.type === "object_creation_expression") {
    return simpleName(e.childForFieldName("type")) === "Random";
  }

  const isShared = nameOf(e) === "Shared" && simpleName(memberOf(e)?.object) === "Random";

  return isShared || (/^_?(random|rnd|rand|rng)$/i.test(nameOf(e)) && /\bnew Random\b/.test(ctx.root.text));
};

/** The name of what a value is for: the variable, the member or the method that returns it. */
function purposeOf(node: Node): string {
  for (let n = node.parent; n; n = n.parent) {
    if (n.type === "assignment_expression") {
      return nameOf(n.childForFieldName("left") ?? n);
    }

    if (["variable_declarator", "method_declaration", "local_function_statement"].includes(n.type)) {
      return n.childForFieldName("name")?.text ?? "";
    }
  }

  return "";
}

export const predictableSecret: Rule = {
  definition: define("predictable-secret", {
    equivalents: { dotnet: ["CA5394"] },
    name: "Tokens and codes should come from a secure random generator",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 15,
    description:
      "Reports `Random` used for a variable, a property or a method whose name speaks of a token, a password, a code to verify or a salt.",
    rationale:
      "`Random` is made to be fast, not secret: from a few values the next ones can be calculated (CWE-338). Use `RandomNumberGenerator`.",
    noncompliantExample: "var resetToken = new Random().Next().ToString();",
    compliantExample: "var resetToken = RandomNumberGenerator.GetHexString(32);",
    references: [REF.randomNumberGenerator, REF.cwe338],
  }),
  visit(node, ctx) {
    const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };

    if (!receiver || !/^(Next(Int64|Double|Single|Bytes)?|GetItems)$/.test(name) || !isGenerator(receiver, ctx)) {
      return;
    }

    const filled = name === "NextBytes" ? args(node)[0] : undefined;

    if (Credentials.isUnguessableName(filled ? nameOf(bare(filled)) : purposeOf(node))) {
      ctx.report(node, "The values of Random can be predicted; use RandomNumberGenerator.");
    }
  },
};

/** The rounds PBKDF2 needs at least; the advice of OWASP is higher, and depends on the hash. */
const MIN_ITERATIONS = 100_000;
const MIN_BCRYPT_COST = 10;

const showsPassword = (node: Node) =>
  contains(node, (n) => n.type === "identifier" && Credentials.isPasswordName(n.text));

const numberOf = (node: Node | undefined): number | undefined =>
  node?.type === "integer_literal" ? Number(node.text.replaceAll("_", "")) : undefined;

/** The argument of a call with a name (`iterationCount: 1000`), or the one in a place. */
function argument(call: Node, name: RegExp, index: number): Node | undefined {
  const given = namedChildrenOf(call.childForFieldName("arguments"));
  const named = given.find((a) => name.test(a.childForFieldName("name")?.text ?? ""));

  return namedChildrenOf(named ?? given[index]).at(-1);
}

/** The iterations of PBKDF2 a call asks for, and the cost of bcrypt. */
function effortOf(node: Node): { iterations?: number | undefined; cost?: number | undefined } {
  if (node.type === "object_creation_expression") {
    const isPbkdf2 = simpleName(node.childForFieldName("type")) === "Rfc2898DeriveBytes";

    return isPbkdf2 ? { iterations: numberOf(argument(node, /^iterations$/, 2)) } : {};
  }

  const { receiver, name } = invocation(node);

  if (name === "Pbkdf2") {
    // KeyDerivation.Pbkdf2 takes the algorithm before the iterations.
    const index = receiver && simpleName(receiver) === "KeyDerivation" ? 3 : 2;

    return { iterations: numberOf(argument(node, /^iteration/, index)) };
  }

  return name === "HashPassword" ? { cost: numberOf(argument(node, /^workFactor$/, 1)) } : {};
}

/** What is weak in the way a call protects a password. */
function weakHashing(node: Node): string | undefined {
  const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };
  const isHash = name === "ComputeHash" || (name === "HashData" && /^(SHA|MD)/.test(nameOf(receiver ?? node)));

  if (isHash) {
    const isKeyed = receiver !== null && /hmac/i.test(receiver.text);

    return !isKeyed && args(node).some(showsPassword)
      ? "A fast hash does not protect a password; use PBKDF2, Argon2 or bcrypt."
      : undefined;
  }

  const { iterations, cost } = effortOf(node);

  if (iterations !== undefined && iterations < MIN_ITERATIONS) {
    return `${iterations} iterations are too few; OWASP advises 600000 with SHA-256.`;
  }

  return cost !== undefined && cost < MIN_BCRYPT_COST ? `A cost of ${cost} is too low; use 10 or more.` : undefined;
}

export const weakPasswordHash: Rule = {
  definition: define("weak-password-hash", {
    equivalents: { dotnet: ["CA5387", "CA5388"] },
    name: "Passwords should be protected by a slow hash",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 60,
    description:
      "Reports passwords given to a general hash such as SHA-256, PBKDF2 with less than 100000 iterations and bcrypt with a cost under 10.",
    rationale:
      "A graphics card tries billions of SHA-256 hashes a second, so a stolen table of passwords is soon read (CWE-916). PBKDF2 with many iterations, Argon2 and bcrypt are slow on purpose.",
    noncompliantExample: "var stored = SHA256.HashData(Encoding.UTF8.GetBytes(password));",
    compliantExample: "var stored = Rfc2898DeriveBytes.Pbkdf2(password, salt, 600_000, HashAlgorithmName.SHA256, 32);",
    references: [REF.owaspPasswords, REF.cwe916],
  }),
  visit(node, ctx) {
    const isCall = node.type === "invocation_expression" || node.type === "object_creation_expression";
    const problem = isCall ? weakHashing(node) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

const SIGNATURE =
  /(signature|hmac|secret|api_?key|(access|auth|api|csrf|xsrf|secret|reset|expected|provided|valid)_?token)$/i;

const COMPARED = new Set([
  "identifier",
  "member_access_expression",
  "conditional_access_expression",
  "element_access_expression",
  "invocation_expression",
]);

/** The name of a compared value: also of `Request.Headers["X-Signature"]`. */
function comparedName(node: Node): string {
  const e = bare(node);
  const [key] = namedChildrenOf(e.childForFieldName("subscript")).flatMap(namedChildrenOf);

  return key ? (literalText(key) ?? "") : nameOf(e);
}

/** The two values a node compares in a time that depends on them. */
function comparedBy(node: Node): Node[] {
  if (node.type === "binary_expression") {
    return ["==", "!="].includes(operatorOf(node) ?? "") ? namedChildrenOf(node) : [];
  }

  const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };

  if (!receiver || !/^(Equals|SequenceEqual)$/.test(name)) {
    return [];
  }

  return /^string$/i.test(receiver.text) ? args(node).slice(0, 2) : [receiver, ...args(node).slice(0, 1)];
}

export const timingUnsafeComparison: Rule = {
  definition: define("timing-unsafe-comparison", {
    name: "Secrets should be compared in constant time",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports `==`, `!=`, `Equals()` and `SequenceEqual()` between two values when the name of one says it is a signature, a key or a token.",
    rationale:
      "The comparison stops at the first different character, so its time tells how many were right, and a secret can be guessed one character at a time (CWE-208). Use `CryptographicOperations.FixedTimeEquals()`.",
    noncompliantExample: "if (signature != expected) { return Unauthorized(); }",
    compliantExample: "if (!CryptographicOperations.FixedTimeEquals(signature, expected)) { return Unauthorized(); }",
    references: [REF.fixedTimeEquals, REF.cwe208],
  }),
  visit(node, ctx) {
    const values = comparedBy(node);

    if (
      values.length === 2 &&
      values.every((value) => COMPARED.has(bare(value).type)) &&
      values.some((value) => SIGNATURE.test(comparedName(value)))
    ) {
      ctx.report(
        node,
        "Compare secrets with CryptographicOperations.FixedTimeEquals(): the time of this comparison tells them.",
      );
    }
  },
};

const LOGGER = /^_?(logger|log|console)$/i;
const LEVELS =
  /^(Log(Trace|Debug|Information|Warning|Error|Critical)?|Trace|Verbose|Debug|Info(rmation)?|Warn(ing)?|Error|Fatal|Write(Line)?)$/;

/** What a call writes in the log. */
function logged(node: Node): Node[] {
  const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };

  const isLogger = receiver !== null && (LOGGER.test(nameOf(receiver)) || isDeclaredAs(receiver, "ILogger"));

  return isLogger && LEVELS.test(name) ? args(node) : [];
}

/** The secrets an argument shows as they are: `password`, `$"{user.Password}"`. */
function secretsIn(node: Node): Node[] {
  const e = bare(node);

  if (e.type === "identifier" || memberOf(e)) {
    return Credentials.isSecretName(nameOf(e)) ? [e] : [];
  }

  // A call can hide the secret, and a comparison or a condition does not show it.
  const isText = e.type === "interpolated_string_expression" || e.type === "interpolation";

  return isText || (e.type === "binary_expression" && operatorOf(e) === "+")
    ? namedChildrenOf(e).flatMap(secretsIn)
    : [];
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
    noncompliantExample: 'logger.LogInformation("Login of {User} with {Password}", user.Name, password);',
    compliantExample: 'logger.LogInformation("Login of {User}", user.Name);',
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
      "A value with a line break adds lines that look like real ones, and can hide an attack or mislead who reads the log (CWE-117). Remove the line breaks, or give the value to the logger as an argument of the template.",
    noncompliantExample: 'app.MapGet("/", (string user) => { logger.LogInformation($"User {user}"); });',
    compliantExample: 'app.MapGet("/", (string user) => { logger.LogInformation("User {User}", user); });',
    references: [REF.owaspLogging, REF.cwe117],
  }),
  visit(node, ctx) {
    for (const text of logged(node)) {
      const isBuilt = ["interpolated_string_expression", "binary_expression"].includes(bare(text).type);

      if (isBuilt && isFromRequest(text, ctx)) {
        ctx.report(
          text,
          "Remove the line breaks from this text of the request, or log it as an argument of the template.",
        );
      }
    }
  },
};
