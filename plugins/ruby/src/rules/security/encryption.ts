// The settings of the encryption, of the XML parsers and of the files.
import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import type { Rule } from "../../rule.js";
import { contains } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, constantName, isConstantValue, keyOf, literalText, option, positional } from "../expressions.js";
import { bodyAround } from "../values.js";
import { valuesOf } from "./request.js";

/** `a.name = value` and `name: value`. */
function setting(node: Node): { name: string; value: Node } | undefined {
  const left = node.type === "assignment" ? node.childForFieldName("left") : null;
  const name = left?.type === "call" ? callOf(left).name : node.type === "pair" && keyOf(node);
  const value = node.childForFieldName(left ? "right" : "value");

  return name && value ? { name, value } : undefined;
}

const OLD_PROTOCOL =
  /^:?["']?(SSLv2|SSLv3|SSLv23|TLSv1|TLSv1_1|SSL2|SSL3|TLS1|TLS1_1)(_(client|server))?["']?$|::(SSL[23]|TLS1|TLS1_1)_VERSION$/;

export const noOldTls: Rule = {
  definition: define("no-old-tls", {
    name: "Old versions of TLS should not be used",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 15,
    description: "Reports `ssl_version`, `min_version` and `max_version` that accept SSL, TLS 1.0 or TLS 1.1.",
    rationale:
      "RFC 8996 forbids TLS 1.0 and 1.1, which rely on weak algorithms: who is on the network can read or change the data (CWE-327). Use TLS 1.2 or 1.3.",
    noncompliantExample: "http.min_version = :TLS1",
    compliantExample: "http.min_version = OpenSSL::SSL::TLS1_2_VERSION",
    references: [REF.rfc8996, REF.cwe327],
  }),
  visit(node, ctx) {
    const { name = "", value } = setting(node) ?? {};

    if (value && /^(ssl_version|min_version|max_version)$/.test(name) && OLD_PROTOCOL.test(value.text)) {
      ctx.report(node, "This version of the protocol is not secure; use TLS 1.2 or TLS 1.3.");
    }
  },
};

export const fixedIv: Rule = {
  definition: define("fixed-iv", {
    name: "The initialization vector should be different every time",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports ciphers used with an initialization vector written in the code.",
    rationale:
      "With the same key and vector, equal data gives equal results, and with GCM the key of the signature can be found (CWE-329). Use a random vector for every message and store it with the result.",
    noncompliantExample: 'cipher.iv = "0000000000000000"',
    compliantExample: "iv = cipher.random_iv",
    references: [REF.rubyCipher, REF.cwe329],
  }),
  visit(node, ctx) {
    const { name, value } = node.type === "assignment" ? (setting(node) ?? {}) : {};

    if (name !== "iv" || !value) {
      return;
    }

    const values = value.type === "identifier" ? valuesOf(value.text, bodyAround(value)) : [value];
    const [only, ...others] = values;
    // `"\0" * 16` is as constant as the text it repeats.
    const repeated = only?.type === "binary" ? only.childForFieldName("left") : only;

    if (repeated && others.length === 0 && isConstantValue(repeated, ctx)) {
      ctx.report(value, "Use a random vector for every message: this one is always the same.");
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
    description: "Reports RSA keys generated with less than 2048 bits.",
    rationale: "NIST SP 800-131A no longer accepts shorter keys, because they can be calculated (CWE-326).",
    noncompliantExample: "key = OpenSSL::PKey::RSA.new(1024)",
    compliantExample: "key = OpenSSL::PKey::RSA.new(3072)",
    references: [REF.nist800131a, REF.cwe326],
  }),
  visit(node, ctx) {
    const { receiver, name = "", args } = node.type === "call" ? callOf(node) : { receiver: null, args: [] };
    const isKey = constantName(receiver) === "OpenSSL::PKey::RSA" && /^(new|generate)$/.test(name);
    const bits = isKey && args[0]?.type === "integer" ? Number(args[0].text.replaceAll("_", "")) : undefined;

    if (bits !== undefined && bits < MIN_RSA_BITS) {
      ctx.report(node, `A key of ${bits} bits is too short; use 2048 or more.`);
    }
  },
};

export const noExternalEntities: Rule = {
  definition: define("no-external-entities", {
    name: "XML should be read without external entities",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 15,
    description:
      "Reports the options `noent` and `dtdload` of Nokogiri and `default_substitute_entities = true` of LibXML.",
    rationale:
      "The option replaces the entities of the document, which can point to a file of the server or to an internal address: who writes the XML reads them (CWE-611).",
    noncompliantExample: "doc = Nokogiri::XML(text) { |config| config.noent }",
    compliantExample: "doc = Nokogiri::XML(text) { |config| config.strict.nonet }",
    references: [REF.owaspXxe, REF.cwe611],
  }),
  visit(node, ctx) {
    const { receiver, name = "" } = node.type === "call" ? callOf(node) : { receiver: null };
    const isOption = /^(noent|dtdload)$/.test(name) && receiver !== null;
    const isConstant = node.type === "scope_resolution" && /ParseOptions::(NOENT|DTDLOAD)$/.test(node.text);
    const { name: set, value } = setting(node) ?? {};

    if (isOption || isConstant || (set === "default_substitute_entities" && value?.type === "true")) {
      ctx.report(node, "Remove this option: it lets the document read files and internal addresses.");
    }
  },
};

const ENTRY = /^(e|f|entry|file|zip_entry|tar_entry)$/;

/** `entry.name`, `entry.full_name`: the path a file has inside an archive. */
const isEntryPath = (node: Node) => {
  const { receiver, name = "" } = node.type === "call" ? callOf(node) : { receiver: null };
  const isName = name === "full_name" || (name === "name" && /entry$|^e$/.test(receiver?.text ?? ""));

  return receiver !== null && isName && (ENTRY.test(receiver.text) || receiver.text.endsWith("entry"));
};

const LOOKS = /^(start_with\?|basename|include\?|cleanpath|relative_path_from|ascend)$/;

const looksAtPath = (scope: Node) =>
  contains(scope, (n) => (n.type === "call" || n.type === "identifier") && LOOKS.test(callOf(n).name ?? ""));

/** The path a call writes. */
function writtenPath(node: Node): Node | undefined {
  const { receiver, name = "", args } = node.type === "call" ? callOf(node) : { receiver: null, args: [] };
  const owner = constantName(receiver) ?? "";

  if (owner === "File" || owner === "IO" || owner === "FileUtils") {
    return /^(open|new|write|binwrite|mkdir_p|mkdir)$/.test(name) ? args[0] : undefined;
  }

  return name === "extract" ? positional(args).find((arg) => contains(arg, isEntryPath)) : undefined;
}

export const archivePath: Rule = {
  definition: define("archive-path", {
    name: "The paths of an archive should be checked before writing",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports files written with the name of an entry of an archive in a function that does not check it.",
    rationale:
      "An entry called `../../.ssh/authorized_keys` leaves the folder and replaces a file of the machine (CWE-22). Resolve the path and check that it starts with the folder.",
    noncompliantExample:
      'zip.each { |entry| File.binwrite(File.join("out", entry.name), entry.get_input_stream.read) }',
    compliantExample:
      'zip.each { |entry| path = File.expand_path(entry.name, "out"); File.binwrite(path, entry.get_input_stream.read) if path.start_with?(root) }',
    references: [REF.owaspPathTraversal, REF.cwe22],
  }),
  visit(node, ctx) {
    const path = writtenPath(node);
    const scope = bodyAround(node);
    const values = path?.type === "identifier" ? valuesOf(path.text, scope) : [];

    if (path && [path, ...values].some((value) => contains(value, isEntryPath)) && !looksAtPath(scope)) {
      ctx.report(path, "An entry can have a path such as ../../file; check that this one stays in the folder.");
    }
  },
};

/** The bit that lets everybody on the machine write. */
const WRITE_FOR_ALL = 0o002;

/** The permissions a call gives: `File.chmod(0777, path)`, `FileUtils.mkdir(path, mode: 0777)`, `File.open(path, "w", 0666)`. */
function modeOf(node: Node): Node | undefined {
  const { receiver, name = "", args } = callOf(node);

  if (name === "chmod" || name === "chmod_R" || name === "lchmod") {
    return args[0];
  }

  const isOpen = constantName(receiver) === "File" && /^(open|new)$/.test(name);

  return option(args, "mode") ?? (isOpen ? positional(args)[2] : undefined);
}

function opensToAll(mode: Node): boolean {
  if (mode.type === "integer") {
    return /^0o?[0-7]+$/.test(mode.text) && (Number.parseInt(mode.text.replace("o", ""), 8) & WRITE_FOR_ALL) !== 0;
  }

  // `"u=rw,o+w"`: without a letter before the sign, the permission is for everybody.
  return (literalText(mode) ?? "").split(",").some((clause) => {
    const [, who = "", given = ""] = /^([ugoa]*)[+=]([rwxX]*)$/.exec(clause) ?? [];

    return given.includes("w") && (who === "" || /[oa]/.test(who));
  });
}

export const worldWritable: Rule = {
  definition: define("world-writable", {
    name: "Files should not be writable by everybody",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description: "Reports permissions such as `0777` and `0666`, which let every user of the machine write.",
    rationale:
      "Any account or program of the machine can change the file, and what reads or runs it afterwards (CWE-732). Give the permission only to the owner: `0600`, `0700`.",
    noncompliantExample: 'File.chmod(0777, "run.sh")',
    compliantExample: 'File.chmod(0700, "run.sh")',
    references: [REF.rubyChmod, REF.cwe732],
  }),
  visit(node, ctx) {
    const mode = node.type === "call" ? modeOf(node) : undefined;

    if (mode && opensToAll(mode)) {
      ctx.report(mode, "Everybody on the machine can change this file; leave the writing to its owner.");
    }
  },
};
