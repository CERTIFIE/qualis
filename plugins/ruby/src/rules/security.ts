import type { Node } from "web-tree-sitter";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { callOf, constantName, keyOf, literalText, simpleName, unwrap } from "./expressions.js";

const UNSAFE_LOADS: Readonly<Record<string, ReadonlySet<string>>> = {
  Marshal: new Set(["load", "restore"]),
  YAML: new Set(["unsafe_load", "unsafe_load_file"]),
  Psych: new Set(["unsafe_load", "unsafe_load_file"]),
};

export const noUnsafeDeserialization: Rule = {
  definition: {
    id: "ruby:no-unsafe-deserialization",
    name: "Data should not be loaded with Marshal or unsafe YAML",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["deserialization", "cwe-502"],
    enabledByDefault: true,
    effortMinutes: 60,
    description:
      "Reports `Marshal.load`, `Marshal.restore`, and `unsafe_load` and `unsafe_load_file` of `YAML` and `Psych`.",
    rationale:
      "These methods create objects of any class the data names, and crafted data can turn that into running code (CWE-502). The Ruby security guide says never to use `Marshal.load` on untrusted data. `JSON.parse` and `YAML.safe_load` only give plain values.",
    exceptions: "`Marshal.load(Marshal.dump(object))`, a deep copy of the program's own object, is ignored.",
    noncompliantExample: "session = Marshal.load(cookie)",
    compliantExample: "session = JSON.parse(cookie)\ncopy = Marshal.load(Marshal.dump(options))",
    references: [REF.rubyMarshal, REF.rubyYaml, REF.cwe502],
  },
  visit(node, ctx) {
    if (node.type !== "call") {
      return;
    }

    const { receiver, name, args } = callOf(node);
    const owner = constantName(receiver) ?? "";
    const source = args[0] && callOf(unwrap(args[0]));
    const isCopy = constantName(source?.receiver) === "Marshal" && source?.name === "dump";

    if (Object.hasOwn(UNSAFE_LOADS, owner) && UNSAFE_LOADS[owner]?.has(name ?? "") && !isCopy) {
      ctx.report(node, `${owner}.${name} can create any object the data names; use JSON.parse or YAML.safe_load.`);
    }
  },
};

const WEAK_HASHES = /^(?:OpenSSL::)?Digest::(MD5|SHA1|RMD160|MD4)$/;
const WEAK_HASH_NAMES = /^(?:md4|md5|sha-?1|rmd160|ripemd160)$/i;

/** The weak algorithm a call uses: `Digest::MD5.hexdigest(x)`, `OpenSSL::Digest.new("SHA1")`. */
function weakHash(node: Node): string | undefined {
  const { receiver, args } = callOf(node);
  const owner = constantName(receiver) ?? "";
  const named = owner === "OpenSSL::Digest" && args[0] ? literalText(args[0]) : undefined;

  return WEAK_HASHES.exec(owner)?.[1] ?? (WEAK_HASH_NAMES.test(named ?? "") ? named : undefined);
}

export const noWeakHash: Rule = {
  definition: {
    id: "ruby:no-weak-hash",
    name: "Uses of weak hash algorithms should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["crypto", "cwe-328"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports MD4, MD5, SHA-1 and RIPEMD-160 used through `Digest` or `OpenSSL::Digest`.",
    rationale:
      "Two contents with the same MD5 or SHA-1 can be produced on purpose, so these hashes do not protect signatures, tokens or integrity (CWE-328). NIST asks to use the SHA-2 or SHA-3 families. For passwords use a slow hash, such as bcrypt with `has_secure_password`.",
    exceptions:
      "A cache key, an ETag or a checksum that an external format requires is acceptable: this is why the rule reports a hotspot to review. Mark it with `# qualis-ignore-next-line ruby:no-weak-hash -- reason`.",
    noncompliantExample: "token = Digest::MD5.hexdigest(secret)",
    compliantExample: "token = Digest::SHA256.hexdigest(secret)",
    references: [REF.nistHashPolicy, REF.cwe328],
  },
  visit(node, ctx) {
    const algorithm = node.type === "call" ? weakHash(node) : undefined;

    if (algorithm) {
      ctx.report(node, `${algorithm.toUpperCase()} is a weak hash algorithm; use SHA-256 or stronger.`);
    }
  },
};

const WEAK_CIPHER = /^(?:des|rc2|rc4|bf|blowfish|cast|idea|seed)\b|^(?:des|cast)\d|[-_]ecb$/i;
const WEAK_CIPHER_CLASS = /^OpenSSL::Cipher::(?:DES|RC2|RC4|BF|CAST5|IDEA)$/;

/** Whether a call creates a cipher that is broken, or that works in ECB mode. */
function createsWeakCipher(node: Node): boolean {
  const { receiver, name, args } = callOf(node);
  const owner = constantName(receiver) ?? "";

  if (name !== "new" || !/^OpenSSL::Cipher\b/.test(owner)) {
    return false;
  }

  return (
    WEAK_CIPHER_CLASS.test(owner) || args.some((arg) => arg.text === ":ECB" || WEAK_CIPHER.test(literalText(arg) ?? ""))
  );
}

export const noWeakCipher: Rule = {
  definition: {
    id: "ruby:no-weak-cipher",
    name: "Broken ciphers and the ECB mode should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["crypto", "cwe-327"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports `OpenSSL::Cipher` created with DES, triple DES, RC2, RC4, Blowfish, CAST5, IDEA or SEED, or in ECB mode.",
    rationale:
      "These ciphers are broken or too weak, and NIST SP 800-131A disallows triple DES for encryption after 2023. ECB encrypts equal blocks to equal blocks and shows the patterns of the content: the Ruby documentation says never to use it, and to prefer an authenticated mode such as GCM (CWE-327).",
    noncompliantExample: 'cipher = OpenSSL::Cipher.new("aes-256-ecb")',
    compliantExample: 'cipher = OpenSSL::Cipher.new("aes-256-gcm")',
    references: [REF.rubyCipher, REF.nist800131a, REF.cwe327],
  },
  visit(node, ctx) {
    if (node.type === "call" && createsWeakCipher(node)) {
      ctx.report(node, "This cipher or mode is not secure; use AES-256-GCM.");
    }
  },
};

/** Whether a pair turns the verification off: `verify_ssl: false`, `ssl: { verify: false }`. */
function disablesVerification(pair: Node): boolean {
  if (pair.childForFieldName("value")?.type !== "false") {
    return false;
  }

  const key = keyOf(pair);
  const around = pair.parent?.parent;

  return key === "verify_ssl" || (key === "verify" && around?.type === "pair" && keyOf(around) === "ssl");
}

export const noCertificateValidationBypass: Rule = {
  definition: {
    id: "ruby:no-certificate-validation-bypass",
    name: "Server certificate validation should not be disabled",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["tls", "cwe-295"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports `OpenSSL::SSL::VERIFY_NONE`, and the options `verify_ssl: false` and `ssl: { verify: false }` of the HTTP clients.",
    rationale:
      "Without validation the client accepts any certificate, so whoever can intercept the traffic can read and change it while posing as the server (CWE-295). To trust an internal authority, give its certificate to the client with `ca_file`.",
    exceptions: "Comparisons with `VERIFY_NONE` are ignored.",
    noncompliantExample: "http.verify_mode = OpenSSL::SSL::VERIFY_NONE",
    compliantExample: 'http.verify_mode = OpenSSL::SSL::VERIFY_PEER\nhttp.ca_file = "config/internal-ca.pem"',
    references: [REF.cwe295],
  },
  visit(node, ctx) {
    const isConstant =
      node.type === "scope_resolution" && simpleName(node) === "VERIFY_NONE" && node.parent?.type !== "binary";

    if (isConstant || (node.type === "pair" && disablesVerification(node))) {
      ctx.report(node, "Do not disable certificate validation.");
    }
  },
};

const ASSIGNMENTS = new Set(["assignment", "operator_assignment"]);

/** The name and the value of an assignment, of a pair or of the default of a parameter. */
function namedValue(node: Node): { name: string | undefined; value: Node | null } | undefined {
  if (ASSIGNMENTS.has(node.type)) {
    const left = node.childForFieldName("left");
    const name = left?.type === "call" ? left.childForFieldName("method")?.text : left?.text.replace(/^[@$]+/, "");

    return { name, value: node.childForFieldName("right") };
  }

  if (node.type === "pair") {
    return { name: keyOf(node), value: node.childForFieldName("value") };
  }

  return ["optional_parameter", "keyword_parameter"].includes(node.type)
    ? { name: node.childForFieldName("name")?.text, value: node.childForFieldName("value") }
    : undefined;
}

/** The text of a value, also when it is frozen. */
function textOf(value: Node): string | undefined {
  const n = unwrap(value);
  const { receiver, name } = n.type === "call" ? callOf(n) : {};

  return literalText(receiver && name === "freeze" ? receiver : n);
}

export const noHardcodedCredentials: Rule = {
  definition: {
    id: "ruby:no-hardcoded-credentials",
    name: "Passwords and keys should not be written in the code",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["secrets", "cwe-798"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports texts of at least four characters without spaces given to a variable, constant, attribute, option or parameter whose name ends with password, secret, api_key, access_token, private_key and similar.",
    rationale:
      "A credential in the code is visible to everyone who can read the repository and its history, and changing it takes a release (CWE-798). Keep it in an environment variable, in a secret store or, in Rails, in the encrypted credentials.",
    exceptions: "Placeholders (`***`, `<password>`) and values equal to the name are ignored.",
    noncompliantExample: 'client.password = "S3cr3t!pass"',
    compliantExample: 'client.password = ENV.fetch("SMTP_PASSWORD")',
    references: [REF.cwe798, REF.owaspHardcodedPassword],
  },
  visit(node, ctx) {
    const { name, value } = namedValue(node) ?? {};

    if (!name || !value || !Credentials.isCredentialName(name)) {
      return;
    }

    const text = textOf(value);

    if (text !== undefined && Credentials.looksLikeSecret(name, text)) {
      ctx.report(value, `Do not hard-code the value of "${name}"; read it from the environment or a secret store.`);
    }
  },
};
