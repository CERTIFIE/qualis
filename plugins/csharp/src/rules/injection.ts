// Security rules: SQL injection, dynamic SQL, hard-coded credentials and XML DTD processing.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES } from "./context.js";
import type { Rule } from "./context.js";
import { simpleName, invocation, args, STRING_LITERALS, literalText, unwrap, SQL_START, classifySql, leadingText, memberAssigned } from "./helpers.js";

const COMMAND_TYPES = new Set(["SqlCommand", "SqliteCommand", "NpgsqlCommand", "MySqlCommand", "OracleCommand", "OleDbCommand", "OdbcCommand"]);

const RAW_SQL_METHODS = new Set(["FromSqlRaw", "ExecuteSqlRaw", "ExecuteSqlRawAsync", "SqlQueryRaw"]);

const DAPPER_METHODS = new Set(["Query", "QueryAsync", "QueryFirst", "QueryFirstAsync", "QueryFirstOrDefault", "QueryFirstOrDefaultAsync", "QuerySingle", "QuerySingleAsync", "QuerySingleOrDefault", "QuerySingleOrDefaultAsync", "QueryMultiple", "QueryMultipleAsync", "Execute", "ExecuteAsync", "ExecuteScalar", "ExecuteScalarAsync", "ExecuteReader", "ExecuteReaderAsync"]);

/** The SQL text argument when `node` passes SQL to a database API. */
function sqlText(node: Node): Node | undefined {
  if (node.type === "object_creation_expression") {
    const name = simpleName(node.childForFieldName("type"));

    return name && COMMAND_TYPES.has(name) ? args(node)[0] : undefined;
  }

  if (node.type === "assignment_expression") {
    return memberAssigned(node) === "CommandText" ? (node.childForFieldName("right") ?? undefined) : undefined;
  }

  if (node.type === "invocation_expression") {
    const { name } = invocation(node);
    const first = args(node)[0];

    if (!name || !first) {
      return undefined;
    }

    if (RAW_SQL_METHODS.has(name)) {
      return first;
    }

    if (DAPPER_METHODS.has(name) && SQL_START.test(leadingText(first))) {
      return first;
    }
  }

  return undefined;
}

const SQL_REFERENCES = [REF.ca2100, REF.efSqlQueries, REF.owaspSqli, REF.cwe89];

export const noSqlInjection: Rule = {
  definition: {
    id: "csharp:no-sql-injection",
    name: "Data should not be concatenated or interpolated into SQL",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["injection", "sql", "cwe-89"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports SQL text passed to an ADO.NET command (`new SqlCommand(...)`, `CommandText = ...`), to EF Core raw SQL methods (`FromSqlRaw`, `ExecuteSqlRaw`, `SqlQueryRaw`) or to Dapper methods, when a variable expression is interpolated or concatenated where SQL expects a data value: inside a quoted literal (`'{name}'`) or after a comparison, `IN (`, `LIKE`, `VALUES (`, `BETWEEN`, `LIMIT` or `OFFSET`.",
    rationale:
      "Microsoft rule CA2100 warns that SQL commands built from user input are vulnerable to SQL injection and recommends parameterized commands. The EF Core documentation explains that `FromSqlRaw` and the other raw methods must never receive interpolated user data, and offers `FromSql`/`FromSqlInterpolated`, which turn interpolations into parameters. OWASP names parameterized queries as the primary defense (CWE-89).",
    exceptions:
      "Interpolations that can only insert constant text (literals, `nameof`, `const` declared in the same file, conditionals between them) are ignored. Identifiers and SQL fragments inserted outside a value position are reported by `csharp:dynamic-sql-review` instead. The rule has no data-flow analysis.",
    noncompliantExample: "var cmd = new SqlCommand($\"SELECT * FROM Users WHERE Name = '{name}'\", connection);",
    compliantExample: "var cmd = new SqlCommand(\"SELECT * FROM Users WHERE Name = @name\", connection);\ncmd.Parameters.AddWithValue(\"@name\", name);",
    references: SQL_REFERENCES,
  },
  visit(node, ctx) {
    const sql = sqlText(node);

    if (sql && classifySql(sql, ctx.constants) === "value") {
      ctx.report(sql, "Pass this value as a query parameter instead of inserting it into the SQL text.");
    }
  },
};

export const dynamicSqlReview: Rule = {
  definition: {
    id: "csharp:dynamic-sql-review",
    name: "Dynamically built SQL should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["injection", "sql", "cwe-89", "review"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports SQL text passed to ADO.NET, EF Core raw SQL or Dapper APIs that inserts variable identifiers or SQL fragments (table, column, schema or role names, generated clauses) by interpolation or concatenation.",
    rationale:
      "Identifiers and SQL fragments cannot be passed as query parameters, so dynamic SQL is sometimes necessary (DDL, generated filters). It is still an injection vector if any inserted piece can be influenced by a user. Microsoft rule CA2100 asks to review such commands; OWASP recommends allow-listing identifiers. This is a security hotspot: it does not lower the security rating, but each occurrence should be reviewed.",
    exceptions: "Mark a reviewed occurrence with `// qualis-ignore-next-line csharp:dynamic-sql-review -- reason`.",
    noncompliantExample: "await admin.ExecuteAsync($\"DROP DATABASE IF EXISTS \\\"{tenant.DatabaseName}\\\"\");",
    compliantExample: "var name = TenantNames.Validate(tenant.DatabaseName);\n// qualis-ignore-next-line csharp:dynamic-sql-review -- name is validated against an allow-list pattern\nawait admin.ExecuteAsync($\"DROP DATABASE IF EXISTS \\\"{name}\\\"\");",
    references: SQL_REFERENCES,
  },
  visit(node, ctx) {
    const sql = sqlText(node);

    if (sql && classifySql(sql, ctx.constants) === "structure") {
      ctx.report(sql, "Review this dynamic SQL: make sure the inserted identifiers or fragments cannot be influenced by users.");
    }
  },
};

const CREDENTIAL_NAME = /(password|passwd|pwd|secret|api[_-]?key|access[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret)$/i;

const CONNECTION_PASSWORD = /(?:^|;)\s*(password|pwd)\s*=\s*([^;]*)/i;

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const PLACEHOLDER = /^([.*xX#_<>{}[\]$%-]+|<[^>]*>|\$\{[^}]*\}|\{[^}]*\})$/;

/** True for values that look like a secret rather than a key name, label or placeholder. */
function looksLikeSecret(name: string, text: string): boolean {
  if (text.length < 4 || /\s/.test(text) || PLACEHOLDER.test(text)) {
    return false;
  }

  return normalize(text) !== normalize(name);
}

function credentialValue(name: string | undefined, value: Node | null | undefined): boolean {
  if (!name || !value || !CREDENTIAL_NAME.test(name)) {
    return false;
  }

  const text = literalText(unwrap(value));

  return text !== undefined && looksLikeSecret(name, text);
}

export const noHardcodedCredentials: Rule = {
  definition: {
    id: "csharp:no-hardcoded-credentials",
    name: "Credentials should not be hard-coded",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "critical",
    tags: ["secrets", "cwe-798"],
    enabledByDefault: true,
    effortMinutes: 30,
    description:
      "Reports string literals (at least four characters, no spaces) assigned to variables, fields, properties or arguments whose name ends with password, pwd, secret, apiKey, accessToken, privateKey, clientSecret and similar, and connection strings containing a literal `Password=` or `Pwd=` value.",
    rationale:
      "Credentials written in source code are visible to everyone with access to the repository, its history and the compiled assemblies, and cannot be rotated without a release. MITRE CWE-798 recommends storing passwords, keys and other credentials outside of the code (configuration, user secrets, a key vault); OWASP classifies hard-coded passwords as a vulnerability.",
    exceptions:
      "Values shorter than four characters, values containing spaces, placeholders (`...`, `***`, `{0}`, `<password>`) and values equal to the name itself in another casing (`DatabasePassword = \"database-password\"`) are ignored.",
    noncompliantExample: "const string ConnectionString = \"Server=db;User Id=app;Password=S3cr3t!;\";",
    compliantExample: "var connectionString = configuration.GetConnectionString(\"Main\");",
    references: [REF.cwe798, REF.owaspHardcodedPassword],
  },
  visit(node, ctx) {
    let name: string | undefined;
    let value: Node | null | undefined;

    if (node.type === "variable_declarator") {
      name = node.childForFieldName("name")?.text;
      value = node.namedChildren.find((c) => c && c.type !== "identifier" && c.type !== "bracketed_argument_list" && c.type !== "tuple_pattern");
    } else if (node.type === "property_declaration") {
      name = node.childForFieldName("name")?.text;
      value = node.childForFieldName("value");
    } else if (node.type === "assignment_expression" && node.childForFieldName("operator")?.type === "=") {
      name = memberAssigned(node);
      value = node.childForFieldName("right");
    } else if (node.type === "argument") {
      name = node.childForFieldName("name")?.text;
      value = node.namedChildren[node.namedChildren.length - 1];
    }

    if (credentialValue(name, value)) {
      ctx.report(value!, `Do not hard-code the value of "${name}"; read it from configuration or a secret store.`);

      return;
    }

    if (STRING_LITERALS.has(node.type)) {
      const match = CONNECTION_PASSWORD.exec(literalText(node) ?? "");
      const secret = match?.[2]?.trim() ?? "";

      if (match && looksLikeSecret(match[1]!, secret)) {
        ctx.report(node, "Do not hard-code passwords in connection strings.");
      }
    }
  },
};

export const noInsecureXmlDtd: Rule = {
  definition: {
    id: "csharp:no-insecure-xml-dtd",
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
    compliantExample: "var settings = new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null };",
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
    } else if (name === "XmlResolver" && value.type === "object_creation_expression" && simpleName(value.childForFieldName("type")) === "XmlUrlResolver") {
      ctx.report(node, "Do not resolve external XML entities; set XmlResolver to null.");
    } else if (name === "ProhibitDtd" && value.text === "false") {
      ctx.report(node, "Do not allow DTDs in XML documents.");
    }
  },
};
