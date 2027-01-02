import type { Node } from "web-tree-sitter";
import { Credentials } from "@qualis/plugin-api";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { bodyOf, namedChildrenOf } from "../syntax.js";
import { literalText, memberAssigned, simpleName, STRING_LITERALS, unwrap } from "./expressions.js";

const INSECURE_SERIALIZERS = new Set([
  "BinaryFormatter",
  "SoapFormatter",
  "NetDataContractSerializer",
  "LosFormatter",
  "ObjectStateFormatter",
]);

/** Json.NET settings that write and read type names from the payload (CA2326). */
const UNSAFE_TYPE_NAME_HANDLING = new Set(["All", "Auto", "Objects", "Arrays"]);

export const noInsecureDeserializer: Rule = {
  definition: {
    id: "csharp:no-insecure-deserializer",
    equivalents: { dotnet: ["CA2300", "CA2321", "CA2326"] },
    name: "Insecure deserializers should not be used",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["deserialization", "cwe-502"],
    enabledByDefault: true,
    effortMinutes: 60,
    description:
      "Reports instantiations of `BinaryFormatter`, `SoapFormatter`, `NetDataContractSerializer`, `LosFormatter` and `ObjectStateFormatter`, Json.NET's `TypeNameHandling` set to `All`, `Auto`, `Objects` or `Arrays`, and `SimpleTypeResolver` (the type resolver that makes `JavaScriptSerializer` unsafe).",
    rationale:
      "Microsoft states that the `BinaryFormatter` type is dangerous and not recommended for data processing: deserializing a crafted payload can run arbitrary code, and the type cannot be made secure. The same guidance covers the related formatters. Json.NET with a `TypeNameHandling` other than `None` and `JavaScriptSerializer` with a `SimpleTypeResolver` create the types the payload names, with the same effect (Microsoft rules CA2326 and CA2321). This is Deserialization of Untrusted Data (CWE-502).",
    noncompliantExample: "var formatter = new BinaryFormatter();\nvar order = (Order)formatter.Deserialize(stream);",
    compliantExample: "var order = JsonSerializer.Deserialize<Order>(stream);",
    references: [REF.binaryFormatter, REF.ca2326, REF.ca2321, REF.cwe502],
  },
  visit(node, ctx) {
    if (node.type === "member_access_expression") {
      const owner = simpleName(node.childForFieldName("expression"));
      const value = simpleName(node.childForFieldName("name"));

      if (owner === "TypeNameHandling" && value && UNSAFE_TYPE_NAME_HANDLING.has(value)) {
        ctx.report(
          node,
          `TypeNameHandling.${value} lets the payload choose the types to create; use TypeNameHandling.None.`,
        );
      }

      return;
    }

    if (node.type !== "object_creation_expression") {
      return;
    }

    const name = simpleName(node.childForFieldName("type"));

    if (name === "SimpleTypeResolver") {
      ctx.report(
        node,
        "SimpleTypeResolver lets the payload choose the types to create; use a resolver that allows known types only.",
      );
    } else if (name && INSECURE_SERIALIZERS.has(name)) {
      ctx.report(
        node.childForFieldName("type")!,
        `${name} is insecure; use System.Text.Json or another safe serializer.`,
      );
    }
  },
};

/** Types whose constructor takes a certificate validation callback. */
const CALLBACK_CONSTRUCTORS = new Set(["SslStream", "RemoteCertificateValidationCallback"]);

/** The arguments of an object creation. */
const argumentsOf = (node: Node) =>
  namedChildrenOf(node.childForFieldName("arguments")).flatMap((arg) => namedChildrenOf(arg).slice(0, 1));

const VALIDATION_CALLBACKS = new Set([
  "ServerCertificateCustomValidationCallback",
  "ServerCertificateValidationCallback",
  "RemoteCertificateValidationCallback",
]);

/** True when a lambda or anonymous method returns the literal `true` unconditionally. */
export function alwaysTrue(node: Node): boolean {
  const n = unwrap(node);

  if (n.type !== "lambda_expression" && n.type !== "anonymous_method_expression") {
    return false;
  }

  const body = bodyOf(n);

  if (!body) {
    return false;
  }

  if (body.type === "block") {
    const [first, ...others] = namedChildrenOf(body).filter((c) => c.type !== "comment");

    return others.length === 0 && first?.type === "return_statement" && first.namedChildren[0]?.text === "true";
  }

  return unwrap(body).text === "true";
}

export const noCertificateValidationBypass: Rule = {
  definition: {
    id: "csharp:no-certificate-validation-bypass",
    equivalents: { dotnet: ["CA5359"] },
    name: "Server certificate validation should not be disabled",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["tls", "cwe-295"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports certificate validation callbacks (`ServerCertificateCustomValidationCallback`, `ServicePointManager.ServerCertificateValidationCallback`, `RemoteCertificateValidationCallback`) assigned a lambda that always returns `true`, or passed one to `new SslStream(…)` or `new RemoteCertificateValidationCallback(…)`, and uses of `HttpClientHandler.DangerousAcceptAnyServerCertificateValidator`.",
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
    } else if (
      node.type === "object_creation_expression" &&
      CALLBACK_CONSTRUCTORS.has(simpleName(node.childForFieldName("type")) ?? "")
    ) {
      // new SslStream(stream, false, (s, c, ch, e) => true): the callback passed as an argument.
      for (const arg of argumentsOf(node).filter(alwaysTrue)) {
        ctx.report(arg, "This callback accepts every certificate; do not disable certificate validation.");
      }
    } else if (
      node.type === "member_access_expression" &&
      simpleName(node.childForFieldName("name")) === "DangerousAcceptAnyServerCertificateValidator"
    ) {
      ctx.report(node, "DangerousAcceptAnyServerCertificateValidator disables certificate validation.");
    }
  },
};

const CONNECTION_PASSWORD = /(?:^|;)\s*(password|pwd)\s*=\s*([^;]*)/i;

/** The children of a declarator that name the variable. */
const DECLARATOR_NAMES = new Set(["identifier", "bracketed_argument_list", "tuple_pattern"]);

type NamedValue = { name: string | undefined; value: Node | null | undefined };

/** The name and the value of a declaration, an assignment or a named argument. */
export function namedValue(node: Node): NamedValue | undefined {
  const name = node.childForFieldName("name")?.text;

  switch (node.type) {
    case "variable_declarator":
      return { name, value: namedChildrenOf(node).find((c) => !DECLARATOR_NAMES.has(c.type)) };
    case "property_declaration": {
      const value = node.childForFieldName("value");

      return { name, value: value?.type === "arrow_expression_clause" ? namedChildrenOf(value)[0] : value };
    }
    case "argument":
      return { name, value: node.namedChildren.at(-1) };
    case "assignment_expression":
      return node.childForFieldName("operator")?.type === "="
        ? { name: memberAssigned(node), value: node.childForFieldName("right") }
        : undefined;
    default:
      return undefined;
  }
}

/** The value of a credential written in the code, with the name it is given to. */
function hardcodedCredential(node: Node): { name: string; value: Node } | undefined {
  const { name, value } = namedValue(node) ?? {};

  if (!name || !value || !Credentials.isCredentialName(name)) {
    return undefined;
  }

  const text = literalText(unwrap(value));

  return text !== undefined && Credentials.looksLikeSecret(name, text) ? { name, value } : undefined;
}

/** Whether a string literal is a connection string with a password. */
function hasConnectionPassword(node: Node): boolean {
  const [, name, secret] = CONNECTION_PASSWORD.exec(literalText(node) ?? "") ?? [];

  return name !== undefined && Credentials.looksLikeSecret(name, secret?.trim() ?? "");
}

export const noHardcodedCredentials: Rule = {
  definition: {
    id: "csharp:no-hardcoded-credentials",
    name: "Passwords and keys should not be written in the code",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["secrets", "cwe-798"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports string literals (at least four characters, no spaces) assigned to variables, fields, properties or arguments, or returned by a property with an expression body, whose name ends with password, pwd, secret, apiKey, accessToken, privateKey, clientSecret and similar, and connection strings containing a literal `Password=` or `Pwd=` value.",
    rationale:
      "Credentials written in source code are visible to everyone with access to the repository, its history and the compiled assemblies, and cannot be rotated without a release. MITRE CWE-798 recommends storing passwords, keys and other credentials outside of the code (configuration, user secrets, a key vault); OWASP classifies hard-coded passwords as a vulnerability.",
    exceptions:
      'Values shorter than four characters, values containing spaces, placeholders (`...`, `***`, `{0}`, `<password>`) and values equal to the name itself in another casing (`DatabasePassword = "database-password"`) are ignored.',
    noncompliantExample: 'const string ConnectionString = "Server=db;User Id=app;Password=S3cr3t!;";',
    compliantExample: 'var connectionString = configuration.GetConnectionString("Main");',
    references: [REF.cwe798, REF.owaspHardcodedPassword],
  },
  visit(node, ctx) {
    const credential = hardcodedCredential(node);

    if (credential) {
      ctx.report(
        credential.value,
        `Do not hard-code the value of "${credential.name}"; read it from configuration or a secret store.`,
      );
    } else if (STRING_LITERALS.has(node.type) && hasConnectionPassword(node)) {
      ctx.report(node, "Do not hard-code passwords in connection strings.");
    }
  },
};

export const noInsecureXmlDtd: Rule = {
  definition: {
    id: "csharp:no-insecure-xml-dtd",
    equivalents: { dotnet: ["CA3075"] },
    name: "XML parsers should not process DTDs or resolve external entities",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["xml", "xxe", "cwe-611"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports `DtdProcessing = DtdProcessing.Parse`, `XmlResolver = new XmlUrlResolver()` and `ProhibitDtd = false`.",
    rationale:
      "Microsoft rule CA3075 explains that processing DTDs with an XML resolver lets a document reference external entities, exposing local files or internal services and enabling denial of service. MITRE classifies the weakness as Improper Restriction of XML External Entity Reference (CWE-611).",
    noncompliantExample: "var settings = new XmlReaderSettings { DtdProcessing = DtdProcessing.Parse };",
    compliantExample:
      "var settings = new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null };",
    references: [REF.ca3075, REF.cwe611],
  },
  visit(node, ctx) {
    if (node.type !== "assignment_expression") {
      return;
    }

    const name = memberAssigned(node);
    const right = node.childForFieldName("right");

    if (!right) {
      return;
    }

    const value = unwrap(right);

    if (name === "DtdProcessing" && /(^|\.)Parse$/.test(value.text)) {
      ctx.report(node, "Do not enable DTD processing; use DtdProcessing.Prohibit or Ignore.");
    } else if (
      name === "XmlResolver" &&
      value.type === "object_creation_expression" &&
      simpleName(value.childForFieldName("type")) === "XmlUrlResolver"
    ) {
      ctx.report(node, "Do not resolve external XML entities; set XmlResolver to null.");
    } else if (name === "ProhibitDtd" && value.text === "false") {
      ctx.report(node, "Do not allow DTDs in XML documents.");
    }
  },
};
