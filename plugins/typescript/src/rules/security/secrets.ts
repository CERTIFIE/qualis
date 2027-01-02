// How passwords, tokens and codes are made, kept and compared.
import ts from "typescript";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import { knownString, resolveCallee } from "../callees.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isAssignment, simpleName, stringValue } from "../expressions.js";
import { containsNode, methodCall } from "../values.js";
import { isTrue, numberOf, objectOf, optionOf } from "./options.js";
import { bare } from "./request.js";

/** What is missing in a call that verifies a JWT. */
function jwtProblem(call: ts.CallExpression, ctx: RuleContext): string | undefined {
  const target = resolveCallee(call.expression, ctx);

  if (target?.module !== "jsonwebtoken") {
    return undefined;
  }

  if (target.member === "decode") {
    return "decode() does not check the signature; use verify() before trusting the token.";
  }

  const [, key, given] = call.arguments;
  const options = objectOf(given, ctx);
  const algorithms = optionOf(options, "algorithms");

  if (target.member !== "verify") {
    return undefined;
  }

  if (algorithms && containsNode(algorithms, (n) => ts.isStringLiteralLike(n) && n.text.toLowerCase() === "none")) {
    return "The algorithm none accepts tokens without a signature.";
  }

  if (key && (key.kind === ts.SyntaxKind.NullKeyword || stringValue(key) === "")) {
    return "Without a key the signature is not checked.";
  }

  return isTrue(optionOf(options, "ignoreExpiration")) ? "This accepts tokens that have expired." : undefined;
}

export const unverifiedJwt: Rule = {
  definition: define("unverified-jwt", {
    name: "The signature and the expiry of a JWT should be checked",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description:
      "Reports `decode()` of `jsonwebtoken`, and `verify()` with the algorithm `none`, without a key or with `ignoreExpiration`.",
    rationale:
      "Anybody can write a token. Only the signature says that it comes from you and was not changed, and the expiry limits the damage of a stolen one (CWE-347).",
    noncompliantExample: "import jwt from 'jsonwebtoken';\nconst user = jwt.decode(token);",
    compliantExample:
      "import jwt from 'jsonwebtoken';\nconst user = jwt.verify(token, key, { algorithms: ['HS256'] });",
    references: [REF.rfc8725, REF.cwe347],
  }),
  visit(node, ctx) {
    const problem = ts.isCallExpression(node) ? jwtProblem(node, ctx) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

const isMathRandom = (node: ts.Node) => {
  const call = methodCall(node);

  return call?.name === "random" && simpleName(call.object) === "Math";
};

/** The name of what a value is for: the variable, the property or the function that returns it. */
function purposeOf(node: ts.Node): string | undefined {
  const owner = ts.findAncestor(
    node,
    (n): n is ts.VariableDeclaration | ts.PropertyAssignment | ts.FunctionDeclaration | ts.MethodDeclaration =>
      ts.isVariableDeclaration(n) ||
      ts.isPropertyAssignment(n) ||
      ts.isFunctionDeclaration(n) ||
      ts.isMethodDeclaration(n),
  );
  const assigned = ts.findAncestor(node, isAssignment);

  return assigned ? simpleName(assigned.left) : owner?.name?.getText();
}

export const predictableSecret: Rule = {
  definition: define("predictable-secret", {
    name: "Tokens and codes should come from a secure random generator",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 15,
    description:
      "Reports `Math.random()` used for a variable, a property or a function whose name speaks of a token, a password, a code to verify or a salt.",
    rationale:
      "`Math.random()` is made to be fast, not secret: from a few values the next ones can be calculated (CWE-338). Use `crypto.randomUUID()` or `crypto.getRandomValues()`.",
    noncompliantExample: "const resetToken = Math.random().toString(36);",
    compliantExample: "const resetToken = crypto.randomUUID();",
    references: [REF.mdnMathRandom, REF.cwe338],
  }),
  visit(node, ctx) {
    if (isMathRandom(node) && Credentials.isUnguessableName(purposeOf(node) ?? "")) {
      ctx.report(node, "The values of Math.random() can be predicted; use the crypto module.");
    }
  },
};

/** The rounds PBKDF2 needs at least; the advice of OWASP is higher, and depends on the hash. */
const MIN_ITERATIONS = 100_000;
const MIN_BCRYPT_COST = 10;

const isPassword = (node: ts.Node) => ts.isIdentifier(node) && Credentials.isPasswordName(node.text);

/** `createHash("sha256").update(password)`. */
function isFastHash(call: ts.CallExpression): boolean {
  const method = methodCall(call);
  const created = method?.name === "update" ? bare(method.object) : undefined;
  const isHash = created && ts.isCallExpression(created) && simpleName(created.expression) === "createHash";

  return isHash === true && method?.args.some((arg) => containsNode(arg, isPassword)) === true;
}

/** What is weak in the way a call protects a password. */
function weakHashing(call: ts.CallExpression, ctx: RuleContext): string | undefined {
  const target = resolveCallee(call.expression, ctx);

  if (isFastHash(call)) {
    return "A fast hash does not protect a password; use scrypt, Argon2 or bcrypt.";
  }

  const [, second, third] = call.arguments;

  if (target?.module === "crypto" && /^pbkdf2(Sync)?$/.test(target.member)) {
    const iterations = third && numberOf(bare(third));

    return iterations !== undefined && iterations < MIN_ITERATIONS
      ? `${iterations} iterations are too few; OWASP advises 600000 with SHA-256.`
      : undefined;
  }

  const isBcrypt = target?.module === "bcrypt" || target?.module === "bcryptjs";
  const cost = isBcrypt && /^hash(Sync)?$/.test(target.member) ? numberOf(second) : undefined;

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
    noncompliantExample:
      "import { createHash } from 'node:crypto';\nconst stored = createHash('sha256').update(password).digest('hex');",
    compliantExample:
      "import { scryptSync } from 'node:crypto';\nconst stored = scryptSync(password, salt, 64).toString('hex');",
    references: [REF.owaspPasswords, REF.cwe916],
  }),
  visit(node, ctx) {
    const problem = ts.isCallExpression(node) ? weakHashing(node, ctx) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

const SIGNATURE =
  /(signature|hmac|secret|api_?key|(access|auth|api|csrf|xsrf|secret|reset|expected|provided|valid)_?token)$/i;
const isCompared = (node: ts.Expression) => {
  const e = bare(node);

  return (
    ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) || ts.isCallExpression(e)
  );
};

const nameOf = (node: ts.Expression) => {
  const e = bare(node);

  return (ts.isElementAccessExpression(e) ? stringValue(e.argumentExpression) : simpleName(e)) ?? "";
};

export const timingUnsafeComparison: Rule = {
  definition: define("timing-unsafe-comparison", {
    name: "Secrets should be compared in constant time",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports `===` and `!==` between two values when the name of one says it is a signature, a key or a token.",
    rationale:
      "The comparison stops at the first different character, so its time tells how many were right, and a secret can be guessed one character at a time (CWE-208). Use `crypto.timingSafeEqual()`.",
    noncompliantExample: "if (signature !== expected) { throw new Error('Refused'); }",
    compliantExample:
      "import { timingSafeEqual } from 'node:crypto';\nif (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) { throw new Error('Refused'); }",
    references: [REF.nodeTimingSafeEqual, REF.cwe208],
  }),
  visit(node, ctx) {
    const isTest =
      ts.isBinaryExpression(node) &&
      [
        ts.SyntaxKind.EqualsEqualsEqualsToken,
        ts.SyntaxKind.ExclamationEqualsEqualsToken,
        ts.SyntaxKind.EqualsEqualsToken,
        ts.SyntaxKind.ExclamationEqualsToken,
      ].includes(node.operatorToken.kind);

    if (!isTest || !isCompared(node.left) || !isCompared(node.right)) {
      return;
    }

    const names = [nameOf(node.left), nameOf(node.right)];

    if (!names.includes("undefined") && names.some((name) => SIGNATURE.test(name))) {
      ctx.report(node, "Compare secrets with crypto.timingSafeEqual(): the time of this comparison tells them.");
    }
  },
};

export const storedToken: Rule = {
  definition: define("stored-token", {
    name: "Tokens should not be kept in the storage of the browser",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 60,
    description: "Reports tokens and passwords saved in `localStorage` or `sessionStorage`.",
    rationale:
      "Every script of the page can read this storage, so one script injected by an attacker is enough to take the session (CWE-922). A cookie with `HttpOnly` cannot be read by scripts.",
    noncompliantExample: "localStorage.setItem('accessToken', token);",
    compliantExample: "localStorage.setItem('theme', theme);",
    references: [REF.owaspHtml5Storage, REF.cwe922],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const [key] = call?.name === "setItem" ? call.args : [];
    const isStorage = call && /^(local|session)Storage$/.test(simpleName(call.object) ?? "");
    const name = key && (knownString(key, ctx) ?? simpleName(key));

    if (isStorage && name && (Credentials.isSecretName(name) || /token$/i.test(name))) {
      ctx.report(node, "Any script of the page can read this token; keep it in a cookie with HttpOnly.");
    }
  },
};
