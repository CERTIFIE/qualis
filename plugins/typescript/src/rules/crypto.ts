import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { knownString, resolveCallee } from "./callees.js";
import { LANGUAGES, type Rule, type RuleContext } from "./context.js";
import { isAssignment, propertyNameText, simpleName, stringValue } from "./expressions.js";

/** Whether an expression is `process.env.NODE_TLS_REJECT_UNAUTHORIZED`, written in any of its forms. */
function isTlsVariable(node: ts.Expression): boolean {
  const name = ts.isElementAccessExpression(node) ? stringValue(node.argumentExpression) : undefined;

  return (
    name === "NODE_TLS_REJECT_UNAUTHORIZED" ||
    (ts.isPropertyAccessExpression(node) && node.name.text === "NODE_TLS_REJECT_UNAUTHORIZED")
  );
}

export const noTlsVerificationDisabled: Rule = {
  definition: {
    id: "typescript:no-tls-verification-disabled",
    name: "TLS certificate verification should not be disabled",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["tls", "node", "cwe-295"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      'Reports `rejectUnauthorized: false` in object literals and assignments of `"0"` to `process.env.NODE_TLS_REJECT_UNAUTHORIZED`.',
    rationale:
      "In `tls.connect()` (and the HTTPS APIs built on it) the server certificate is verified unless `rejectUnauthorized` is `false`. The Node.js CLI documentation states that setting `NODE_TLS_REJECT_UNAUTHORIZED` to `0` disables certificate validation, making TLS and HTTPS insecure, and strongly discourages it. Without validation, a man-in-the-middle can impersonate the server (CWE-295).",
    noncompliantExample: "https.request({ host, rejectUnauthorized: false });",
    compliantExample: 'https.request({ host, ca: fs.readFileSync("internal-ca.pem") });',
    references: [REF.nodeTlsConnect, REF.nodeTlsEnv, REF.cwe295],
  },
  visit(node, ctx) {
    if (
      ts.isPropertyAssignment(node) &&
      propertyNameText(node.name) === "rejectUnauthorized" &&
      node.initializer.kind === ts.SyntaxKind.FalseKeyword
    ) {
      ctx.report(node, "Do not disable TLS certificate verification.");

      return;
    }

    if (isAssignment(node) && isTlsVariable(node.left)) {
      const right = skipParens(node.right);
      const value = stringValue(right) ?? (ts.isNumericLiteral(right) ? right.text : undefined);

      if (value === "0") {
        ctx.report(node, "Do not disable TLS certificate verification for the whole process.");
      }
    }
  },
};

const WEAK_HASH = /^(rsa-)?(md2|md4|md5|sha1|sha-1)$/i;

/** `createHash` of the crypto module, or of an object called `crypto` that nothing in the file declares. */
function isCreateHash(callee: ts.Expression, ctx: RuleContext): boolean {
  const target = resolveCallee(callee, ctx);

  if (target) {
    return target.module === "crypto" && target.member === "createHash";
  }

  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === "createHash" &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === "crypto"
  );
}

export const noWeakHash: Rule = {
  definition: {
    id: "typescript:no-weak-hash",
    name: "Uses of weak hash algorithms should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["crypto", "node", "cwe-328"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports `crypto.createHash()` calls with MD2, MD4, MD5 or SHA-1. A security hotspot: whether the weakness matters depends on the use, which only a reviewer can tell.",
    rationale:
      "Practical collision attacks exist against MD5 and SHA-1. RFC 6151 states that MD5 is no longer acceptable where collision resistance is required, NIST disallows SHA-1 for generating digital signatures (SP 800-131A Rev. 2) and its hash-function policy asks to move away from SHA-1 in all applications. Using them for integrity or security purposes is a weak-hash weakness (CWE-328).",
    exceptions:
      "Non-security uses (cache keys, ETags, interoperability with legacy formats) are acceptable: this is why the rule reports a hotspot to review, not a vulnerability. Mark a reviewed occurrence with a `qualis-ignore-next-line typescript:no-weak-hash -- reason` comment.",
    noncompliantExample:
      'import { createHash } from "node:crypto";\nconst digest = createHash("md5").update(password).digest("hex");',
    compliantExample:
      'import { createHash } from "node:crypto";\nconst digest = createHash("sha256").update(data).digest("hex");',
    references: [REF.nodeCreateHash, REF.rfc6151, REF.nist800131a, REF.nistHashPolicy, REF.cwe328],
  },
  visit(node, ctx) {
    const argument = ts.isCallExpression(node) ? node.arguments[0] : undefined;

    if (!argument || !ts.isCallExpression(node) || !isCreateHash(node.expression, ctx)) {
      return;
    }

    const algorithm = knownString(argument, ctx);

    if (algorithm && WEAK_HASH.test(algorithm)) {
      ctx.report(argument, `Use a stronger hash algorithm than ${algorithm.toUpperCase()} (e.g. SHA-256).`);
    }
  },
};

/** DES, triple DES, RC2, RC4 and any ECB mode. */
const WEAK_CIPHER =
  /^(des(-ede3?)?(-(cbc|cfb|cfb1|cfb8|ofb|ecb))?|des3|des-ede3-cbc|desx(-cbc)?|rc2(-[a-z0-9-]+)?|rc4(-[a-z0-9-]+)?|.*-ecb)$/i;

export const noWeakCipher: Rule = {
  definition: {
    id: "typescript:no-weak-cipher",
    name: "Broken or risky ciphers should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["crypto", "node", "cwe-327"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `crypto.createCipheriv()` / `createDecipheriv()` calls using DES, triple DES (TDEA), RC2, RC4 or the ECB mode of any cipher.",
    rationale:
      "NIST SP 800-131A Rev. 2 disallows two-key TDEA for encryption and three-key TDEA after 2023; RFC 7465 prohibits RC4 in TLS because of its known biases; the OWASP Cryptographic Storage Cheat Sheet states that ECB should not be used outside of very specific circumstances because identical plaintext blocks produce identical ciphertext. These are broken or risky algorithms (CWE-327); prefer an authenticated mode such as AES-GCM.",
    noncompliantExample:
      'import { createCipheriv } from "node:crypto";\nconst cipher = createCipheriv("des-ede3-cbc", key, iv);',
    compliantExample:
      'import { createCipheriv } from "node:crypto";\nconst cipher = createCipheriv("aes-256-gcm", key, iv);',
    references: [REF.nodeCreateCipheriv, REF.nist800131a, REF.rfc7465, REF.owaspCryptoStorage, REF.cwe327],
  },
  visit(node, ctx) {
    const argument = ts.isCallExpression(node) ? node.arguments[0] : undefined;

    if (!argument || !ts.isCallExpression(node)) {
      return;
    }

    const name = resolveCallee(node.expression, ctx)?.member ?? simpleName(node.expression);

    if (!name || !/^create(De)?[Cc]ipher(iv)?$/.test(name)) {
      return;
    }

    const algorithm = knownString(argument, ctx);

    if (algorithm && WEAK_CIPHER.test(algorithm)) {
      ctx.report(argument, `"${algorithm}" is a broken or risky cipher; use AES-GCM or ChaCha20-Poly1305.`);
    }
  },
};
