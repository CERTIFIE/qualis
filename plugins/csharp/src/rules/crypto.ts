// Security rules: insecure deserialization, weak hashes and ciphers, certificate validation bypass.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES } from "./context.js";
import type { Rule } from "./context.js";
import { simpleName, invocation, unwrap, memberAssigned } from "./helpers.js";

const INSECURE_SERIALIZERS = new Set(["BinaryFormatter", "SoapFormatter", "NetDataContractSerializer", "LosFormatter", "ObjectStateFormatter"]);

export const noInsecureDeserializer: Rule = {
  definition: {
    id: "csharp:no-insecure-deserializer",
    name: "BinaryFormatter and related serializers should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["deserialization", "cwe-502"],
    enabledByDefault: true,
    effortMinutes: 60,
    description: "Reports instantiations of `BinaryFormatter`, `SoapFormatter`, `NetDataContractSerializer`, `LosFormatter` and `ObjectStateFormatter`.",
    rationale:
      "Microsoft states that the `BinaryFormatter` type is dangerous and not recommended for data processing: deserializing a crafted payload can run arbitrary code, and the type cannot be made secure. The same guidance covers the related formatters. This is Deserialization of Untrusted Data (CWE-502).",
    noncompliantExample: "var formatter = new BinaryFormatter();\nvar order = (Order)formatter.Deserialize(stream);",
    compliantExample: "var order = JsonSerializer.Deserialize<Order>(stream);",
    references: [REF.binaryFormatter, REF.cwe502],
  },
  visit(node, ctx) {
    if (node.type !== "object_creation_expression") {
      return;
    }

    const name = simpleName(node.childForFieldName("type"));

    if (name && INSECURE_SERIALIZERS.has(name)) {
      ctx.report(node.childForFieldName("type")!, `${name} is insecure; use System.Text.Json or another safe serializer.`);
    }
  },
};

const WEAK_HASH_TYPES = new Set(["MD5", "SHA1", "RIPEMD160"]);

const WEAK_HASH_CLASSES = new Set(["MD5CryptoServiceProvider", "MD5Cng", "SHA1CryptoServiceProvider", "SHA1Managed", "SHA1Cng", "RIPEMD160Managed"]);

const HASH_FACTORIES = new Set(["Create", "HashData", "HashDataAsync", "TryHashData"]);

export const noWeakHash: Rule = {
  definition: {
    id: "csharp:no-weak-hash",
    name: "Uses of weak hash algorithms should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["crypto", "cwe-328"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports uses of MD5, SHA-1 and RIPEMD-160: `MD5.Create()`, `SHA1.HashData()`, `new SHA1Managed()` and similar. A security hotspot, as in the TypeScript rule: whether the weakness matters depends on the use, which only a reviewer can tell.",
    rationale:
      "Microsoft code analysis rules CA5351 (broken algorithms: MD5) and CA5350 (weak algorithms: SHA-1, RIPEMD-160) ask to replace these hash functions with SHA-2 family algorithms because collisions can be produced. Using them for integrity or security is a weak-hash weakness (CWE-328).",
    exceptions: "Non-security uses (checksums required by an external format, cache keys, ETags) are acceptable: this is why the rule reports a hotspot to review, not a vulnerability. Mark a reviewed occurrence with `// qualis-ignore-next-line csharp:no-weak-hash -- reason`.",
    noncompliantExample: "using var md5 = MD5.Create();",
    compliantExample: "using var sha = SHA256.Create();",
    references: [REF.ca5351, REF.ca5350, REF.cwe328],
  },
  visit(node, ctx) {
    if (node.type === "invocation_expression") {
      const { receiver, name } = invocation(node);
      const type = simpleName(receiver);

      if (type && WEAK_HASH_TYPES.has(type) && name && HASH_FACTORIES.has(name)) {
        ctx.report(node, `${type} is a weak hash algorithm; use SHA-256 or stronger.`);
      }
    } else if (node.type === "object_creation_expression") {
      const name = simpleName(node.childForFieldName("type"));

      if (name && WEAK_HASH_CLASSES.has(name)) {
        ctx.report(node, `${name} is a weak hash algorithm; use SHA-256 or stronger.`);
      }
    }
  },
};

const WEAK_CIPHER_TYPES = new Set(["DES", "TripleDES", "RC2"]);

const WEAK_CIPHER_CLASSES = new Set(["DESCryptoServiceProvider", "TripleDESCryptoServiceProvider", "TripleDESCng", "RC2CryptoServiceProvider"]);

const UNSAFE_MODES = new Set(["ECB", "OFB", "CFB"]);

export const noWeakCipher: Rule = {
  definition: {
    id: "csharp:no-weak-cipher",
    name: "Broken or risky ciphers and cipher modes should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["crypto", "cwe-327"],
    enabledByDefault: true,
    effortMinutes: 30,
    description: "Reports DES, triple DES and RC2 (`DES.Create()`, `new TripleDESCryptoServiceProvider()`, …) and the `CipherMode.ECB`, `CipherMode.OFB` and `CipherMode.CFB` modes.",
    rationale:
      "CA5351 lists DES and RC2 as broken algorithms and CA5350 lists TripleDES as weak; NIST SP 800-131A Rev. 2 disallows two-key TDEA and, after 2023, three-key TDEA for encryption. CA5358 flags ECB, OFB and CFB as unsafe cipher modes. These are broken or risky algorithms (CWE-327); use AES with an authenticated mode such as `AesGcm`.",
    noncompliantExample: "using var des = TripleDES.Create();\naes.Mode = CipherMode.ECB;",
    compliantExample: "using var aes = new AesGcm(key, tagSizeInBytes: 16);",
    references: [REF.ca5351, REF.ca5350, REF.ca5358, REF.nist800131a, REF.cwe327],
  },
  visit(node, ctx) {
    if (node.type === "invocation_expression") {
      const { receiver, name } = invocation(node);
      const type = simpleName(receiver);

      if (type && WEAK_CIPHER_TYPES.has(type) && name === "Create") {
        ctx.report(node, `${type} is a broken or weak cipher; use AES-GCM.`);
      }
    } else if (node.type === "object_creation_expression") {
      const name = simpleName(node.childForFieldName("type"));

      if (name && WEAK_CIPHER_CLASSES.has(name)) {
        ctx.report(node, `${name} is a broken or weak cipher; use AES-GCM.`);
      }
    } else if (node.type === "member_access_expression") {
      const owner = simpleName(node.childForFieldName("expression"));
      const mode = simpleName(node.childForFieldName("name"));

      if (owner === "CipherMode" && mode && UNSAFE_MODES.has(mode)) {
        ctx.report(node, `CipherMode.${mode} is unsafe; use an authenticated mode such as AES-GCM.`);
      }
    }
  },
};

const VALIDATION_CALLBACKS = new Set(["ServerCertificateCustomValidationCallback", "ServerCertificateValidationCallback", "RemoteCertificateValidationCallback"]);

/** True when a lambda or anonymous method returns the literal `true` unconditionally. */
function alwaysTrue(node: Node): boolean {
  const n = unwrap(node);

  if (n.type !== "lambda_expression" && n.type !== "anonymous_method_expression") {
    return false;
  }

  const body = n.childForFieldName("body") ?? n.namedChildren.find((c) => c?.type === "block") ?? null;

  if (!body) {
    return false;
  }

  if (body.type === "block") {
    const statements = body.namedChildren.filter((c) => c && c.type !== "comment");
    const first = statements[0];

    return statements.length === 1 && first?.type === "return_statement" && first.namedChildren[0]?.text === "true";
  }

  return unwrap(body).text === "true";
}

export const noCertificateValidationBypass: Rule = {
  definition: {
    id: "csharp:no-certificate-validation-bypass",
    name: "Server certificate validation should not be disabled",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["tls", "cwe-295"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports certificate validation callbacks (`ServerCertificateCustomValidationCallback`, `ServicePointManager.ServerCertificateValidationCallback`, `RemoteCertificateValidationCallback`) assigned a lambda that always returns `true`, and uses of `HttpClientHandler.DangerousAcceptAnyServerCertificateValidator`.",
    rationale:
      "A callback that accepts every certificate disables TLS server authentication, so any machine able to intercept the traffic can impersonate the server. Microsoft rule CA5359 asks not to disable certificate validation; MITRE classifies the weakness as Improper Certificate Validation (CWE-295).",
    noncompliantExample: "handler.ServerCertificateCustomValidationCallback = (msg, cert, chain, errors) => true;",
    compliantExample: "// Trust the internal CA by installing it in the machine store instead of disabling validation.",
    references: [REF.ca5359, REF.cwe295],
  },
  visit(node, ctx) {
    if (node.type === "assignment_expression") {
      const name = memberAssigned(node);
      const right = node.childForFieldName("right");

      if (name && VALIDATION_CALLBACKS.has(name) && right && alwaysTrue(right)) {
        ctx.report(node, "This callback accepts every certificate; do not disable certificate validation.");
      }
    } else if (node.type === "member_access_expression" && simpleName(node.childForFieldName("name")) === "DangerousAcceptAnyServerCertificateValidator") {
      ctx.report(node, "DangerousAcceptAnyServerCertificateValidator disables certificate validation.");
    }
  },
};
