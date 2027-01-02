// The settings of the encryption: of the connections, of the files and of the keys.
import ts from "typescript";
import { RegexRisk, WebAddress } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import { knownString, resolveCallee } from "../callees.js";
import { constantStringValue } from "../constants.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { propertyNameText, simpleName, stringValue } from "../expressions.js";
import { bindingOf } from "../scopes.js";
import { requestedAddress } from "./injection.js";
import { isTrue, numberOf, objectOf, optionOf } from "./options.js";
import { bare, startOf } from "./request.js";

const OLD_PROTOCOL =
  /^(SSLv2|SSLv3|TLSv1|TLSv1\.1)(_(client_|server_)?method)?$|^(SSLv[23]|TLSv1(_1)?)_(client_|server_)?method$/;

export const noOldTls: Rule = {
  definition: define("no-old-tls", {
    name: "Old versions of TLS should not be used",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 15,
    description: "Reports `minVersion`, `maxVersion` and `secureProtocol` that accept SSL, TLS 1.0 or TLS 1.1.",
    rationale:
      "RFC 8996 forbids TLS 1.0 and 1.1, which rely on weak algorithms: who is on the network can read or change the data (CWE-327). Use TLS 1.2 or 1.3.",
    noncompliantExample: "const server = tls.createServer({ minVersion: 'TLSv1' });",
    compliantExample: "const server = tls.createServer({ minVersion: 'TLSv1.2' });",
    references: [REF.rfc8996, REF.cwe327],
  }),
  visit(node, ctx) {
    const name = ts.isPropertyAssignment(node) ? propertyNameText(node.name) : undefined;

    if (!ts.isPropertyAssignment(node) || !/^(minVersion|maxVersion|secureProtocol)$/.test(name ?? "")) {
      return;
    }

    if (OLD_PROTOCOL.test(stringValue(node.initializer) ?? "")) {
      ctx.report(node, "This version of the protocol is not secure; use TLSv1.2 or TLSv1.3.");
    }
  },
};

/** Whether a value is the same at every run: a literal, or a buffer filled with one. */
function isFixed(node: ts.Expression, ctx: RuleContext): boolean {
  const e = bare(node);

  if (constantStringValue(e, ctx) !== undefined || ts.isArrayLiteralExpression(e)) {
    return true;
  }

  if (ts.isCallExpression(e) || ts.isNewExpression(e)) {
    const name = simpleName(e.expression) ?? "";
    const [first] = e.arguments ?? [];

    return (
      (name === "from" && first !== undefined && isFixed(first, ctx)) ||
      ((name === "alloc" || name === "Uint8Array") && !isFilledLater(e))
    );
  }

  const declaration = ts.isIdentifier(e) ? bindingOf(e, ctx) : undefined;

  return (
    declaration !== undefined &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer !== undefined &&
    isFixed(declaration.initializer, ctx)
  );
}

/** Whether an empty buffer gets its bytes after: `getRandomValues(iv)`, `counter.copy(iv)`, `iv.writeUInt32BE(n)`. */
function isFilledLater(buffer: ts.Expression): boolean {
  const { parent } = buffer;

  if (!ts.isVariableDeclaration(parent) || !ts.isIdentifier(parent.name)) {
    // `crypto.getRandomValues(new Uint8Array(12))` is the value of the call, not this one.
    return false;
  }

  const name = parent.name.text;

  return new RegExp(
    String.raw`(getRandomValues|randomFill(Sync)?|\.copy|\.set)\(${name}\b|\b${name}(\.(write|set|fill)|\[)`,
  ).test(buffer.getSourceFile().text);
}

export const fixedIv: Rule = {
  definition: define("fixed-iv", {
    name: "The initialization vector should be different every time",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports `createCipheriv()` with an initialization vector written in the code.",
    rationale:
      "With the same key and vector, equal data gives equal results, and with GCM the key of the signature can be found (CWE-329). Use `randomBytes()` for every message and store the vector with the result.",
    noncompliantExample:
      "import { createCipheriv } from 'node:crypto';\nconst cipher = createCipheriv('aes-256-cbc', key, '0000000000000000');",
    compliantExample:
      "import { createCipheriv, randomBytes } from 'node:crypto';\nconst cipher = createCipheriv('aes-256-gcm', key, randomBytes(12));",
    references: [REF.nodeCreateCipheriv, REF.cwe329],
  }),
  visit(node, ctx) {
    const isCipher = ts.isCallExpression(node) && resolveCallee(node.expression, ctx)?.member === "createCipheriv";
    const iv = isCipher ? node.arguments[2] : undefined;

    if (iv && iv.kind !== ts.SyntaxKind.NullKeyword && isFixed(iv, ctx)) {
      ctx.report(iv, "Use randomBytes() for every message: this vector is always the same.");
    }
  },
};

const MIN_RSA_BITS = 2048;

export const shortRsaKey: Rule = {
  definition: define("short-rsa-key", {
    name: "RSA keys should have at least 2048 bits",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 20,
    description: "Reports RSA keys generated with a `modulusLength` under 2048.",
    rationale: "NIST SP 800-131A no longer accepts shorter keys, because they can be calculated (CWE-326).",
    noncompliantExample:
      "import { generateKeyPairSync } from 'node:crypto';\nconst pair = generateKeyPairSync('rsa', { modulusLength: 1024 });",
    compliantExample:
      "import { generateKeyPairSync } from 'node:crypto';\nconst pair = generateKeyPairSync('rsa', { modulusLength: 3072 });",
    references: [REF.nist800131a, REF.cwe326],
  }),
  visit(node, ctx) {
    const length = ts.isPropertyAssignment(node) && propertyNameText(node.name) === "modulusLength" && node.initializer;
    const bits = length ? numberOf(length) : undefined;

    if (bits !== undefined && bits < MIN_RSA_BITS) {
      ctx.report(node, `A key of ${bits} bits is too short; use 2048 or more.`);
    }
  },
};

export const noClearText: Rule = {
  definition: define("no-clear-text", {
    name: "Data should not travel in clear over HTTP",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description: "Reports calls to an address that starts with `http://` and is not local.",
    rationale:
      "Everybody on the way can read and change what is sent and received, passwords included (CWE-319). Use `https://`.",
    exceptions: "The addresses of the machine, of private networks and the ones reserved for examples are ignored.",
    noncompliantExample: "const answer = await fetch('http://api.acme.io/login');",
    compliantExample: "const answer = await fetch('https://api.acme.io/login');",
    references: [REF.owaspTls, REF.cwe319],
  }),
  visit(node, ctx) {
    const address = ts.isCallExpression(node) ? requestedAddress(node, ctx) : undefined;

    if (address && WebAddress.isClearText(startOf(address, ctx))) {
      ctx.report(address, "Use https: everybody on the way can read and change this data.");
    }
  },
};

export const noExternalEntities: Rule = {
  definition: define("no-external-entities", {
    name: "XML should be read without external entities",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 15,
    description: "Reports `libxmljs` and the packages made from it used with the option `noent: true`.",
    rationale:
      "The option replaces the entities of the document, which can point to a file of the server or to an internal address: who writes the XML reads them (CWE-611).",
    noncompliantExample: "import libxml from 'libxmljs2';\nconst doc = libxml.parseXml(text, { noent: true });",
    compliantExample: "import libxml from 'libxmljs2';\nconst doc = libxml.parseXml(text);",
    references: [REF.owaspXxe, REF.cwe611],
  }),
  visit(node, ctx) {
    const module = ts.isCallExpression(node) ? resolveCallee(node.expression, ctx)?.module : undefined;

    if (!ts.isCallExpression(node) || !module?.startsWith("libxml")) {
      return;
    }

    const options = node.arguments.map((arg) => objectOf(arg, ctx));

    if (options.some((object) => isTrue(optionOf(object, "noent")))) {
      ctx.report(node, "Remove noent: it lets the document read files and internal addresses.");
    }
  },
};

/** The text of a regular expression: of `/…/`, or of `new RegExp("…")`. */
function expressionOf(node: ts.Node, ctx: RuleContext): string | undefined {
  if (ts.isRegularExpressionLiteral(node)) {
    return node.text.slice(1, node.text.lastIndexOf("/"));
  }

  const isCreated = (ts.isNewExpression(node) || ts.isCallExpression(node)) && simpleName(node.expression) === "RegExp";

  return isCreated ? knownString(node.arguments?.[0], ctx) : undefined;
}

export const slowRegex: Rule = {
  definition: define("slow-regex", {
    name: "A regular expression should not take an exponential time",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 30,
    description:
      "Reports regular expressions with a repetition inside another that can divide the same text in many ways, such as `(a+)+$`.",
    rationale:
      "When the text does not match, every way is tried, and each character more doubles the time: a few dozen are enough to block the process (CWE-1333). Write the expression so that only one way is possible.",
    noncompliantExample: "const isName = /^(\\w+\\s?)*$/.test(text);",
    compliantExample: "const isName = /^\\w+(\\s\\w+)*$/.test(text);",
    references: [REF.owaspRedos, REF.cwe1333],
  }),
  visit(node, ctx) {
    const source = expressionOf(node, ctx);

    if (source !== undefined && RegexRisk.find(source) !== undefined) {
      ctx.report(
        node,
        "A text that does not match can keep this expression busy for hours; remove the double repetition.",
      );
    }
  },
};
