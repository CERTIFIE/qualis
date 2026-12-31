import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { invocation, simpleName } from "./expressions.js";

const WEAK_HASH_TYPES = new Set(["MD5", "SHA1", "RIPEMD160"]);

const WEAK_HASH_CLASSES = new Set([
  "MD5CryptoServiceProvider",
  "MD5Cng",
  "SHA1CryptoServiceProvider",
  "SHA1Managed",
  "SHA1Cng",
  "RIPEMD160Managed",
]);

const HASH_FACTORIES = new Set(["Create", "HashData", "HashDataAsync", "TryHashData"]);

export const noWeakHash: Rule = {
  definition: {
    id: "csharp:no-weak-hash",
    equivalents: { dotnet: ["CA5350", "CA5351"] },
    name: "Uses of weak hash algorithms should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["crypto", "cwe-328"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports uses of MD5, SHA-1 and RIPEMD-160: `MD5.Create()`, `SHA1.HashData()`, `new SHA1Managed()` and similar. A security hotspot, as in the TypeScript rule: whether the weakness matters depends on the use, which only a reviewer can tell.",
    rationale:
      "Microsoft code analysis rules CA5351 (broken algorithms: MD5) and CA5350 (weak algorithms: SHA-1, RIPEMD-160) ask to replace these hash functions with SHA-2 family algorithms because collisions can be produced. Using them for integrity or security is a weak-hash weakness (CWE-328).",
    exceptions:
      "Non-security uses (checksums required by an external format, cache keys, ETags) are acceptable: this is why the rule reports a hotspot to review, not a vulnerability. Mark a reviewed occurrence with `// qualis-ignore-next-line csharp:no-weak-hash -- reason`.",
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

const WEAK_CIPHER_CLASSES = new Set([
  "DESCryptoServiceProvider",
  "TripleDESCryptoServiceProvider",
  "TripleDESCng",
  "RC2CryptoServiceProvider",
]);

const UNSAFE_MODES = new Set(["ECB", "OFB", "CFB"]);

export const noWeakCipher: Rule = {
  definition: {
    id: "csharp:no-weak-cipher",
    equivalents: { dotnet: ["CA5350", "CA5351", "CA5358"] },
    name: "Broken or risky ciphers and cipher modes should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["crypto", "cwe-327"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports DES, triple DES and RC2 (`DES.Create()`, `new TripleDESCryptoServiceProvider()`, …) and the `CipherMode.ECB`, `CipherMode.OFB` and `CipherMode.CFB` modes.",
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
