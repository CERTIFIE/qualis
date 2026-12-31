import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { namedChildrenOf } from "../syntax.js";
import { interpolated, isAddition, isConstantValue, NO_CONSTANTS } from "./constants.js";
import { args, invocation, literalText, memberAssigned, simpleName, STRING_LITERALS, unwrap } from "./expressions.js";

/** Pieces of a string expression in source order: literal text or an inserted expression. */
type Piece = { text: string } | { inserted: Node };

/** The piece of an expression that is not text: `?` when it can only be constant. */
const insertedPiece = (node: Node, constants: ReadonlySet<string>): Piece =>
  isConstantValue(node, constants) ? { text: "?" } : { inserted: node };

function interpolatedPieces(node: Node, constants: ReadonlySet<string>): Piece[] {
  if (node.type === "string_content" || node.type === "escape_sequence") {
    return [{ text: node.text }];
  }

  const [expression] = node.type === "interpolation" ? interpolated(node) : [];

  return expression ? [insertedPiece(expression, constants)] : [];
}

function pieces(node: Node | null, constants: ReadonlySet<string>): Piece[] {
  if (!node) {
    return [];
  }

  const n = unwrap(node);

  if (STRING_LITERALS.has(n.type)) {
    return [{ text: literalText(n) ?? "" }];
  }

  if (n.type === "interpolated_string_expression") {
    return namedChildrenOf(n).flatMap((c) => interpolatedPieces(c, constants));
  }

  if (isAddition(n)) {
    return [...pieces(n.childForFieldName("left"), constants), ...pieces(n.childForFieldName("right"), constants)];
  }

  return [insertedPiece(n, constants)];
}

const SQL_START =
  /^\s*(select|insert|update|delete|merge|with|create|alter|drop|truncate|exec|execute|grant|revoke)\b/i;
/** Text that places the next inserted expression where SQL expects a data value. */
const VALUE_CONTEXT = /(=|<>|!=|<|>|\bin\s*\(|\blike|\bvalues\s*\(|\bbetween|\blimit|\boffset|\btop\s*\(?)$/i;

type SqlKind = "value" | "structure";

/**
 * Classifies a string expression used as SQL text: `value` when variable data is
 * inserted where a data value is expected (inside '...' or after an operator),
 * `structure` when only identifiers or fragments are inserted, undefined when the
 * text is constant or does not build SQL from expressions.
 */
function classifySql(node: Node, constants: ReadonlySet<string>): SqlKind | undefined {
  const n = unwrap(node);

  if (n.type !== "interpolated_string_expression" && !isAddition(n)) {
    return undefined;
  }

  let before = "";
  let kind: SqlKind | undefined;

  for (const piece of pieces(n, constants)) {
    if ("text" in piece) {
      before += piece.text;
      continue;
    }

    const insideQuotes = (before.match(/'/g)?.length ?? 0) % 2 === 1;

    // Trimmed first: a trailing \s* in the expression would backtrack on long runs of spaces.
    if (insideQuotes || VALUE_CONTEXT.test(before.trimEnd())) {
      return "value";
    }

    kind = "structure";
    before += "x";
  }

  return kind;
}

function leadingText(node: Node): string {
  const first = pieces(node, NO_CONSTANTS)[0];

  return first && "text" in first ? first.text : "";
}

const COMMAND_TYPES = new Set([
  "SqlCommand",
  "SqliteCommand",
  "NpgsqlCommand",
  "MySqlCommand",
  "OracleCommand",
  "OleDbCommand",
  "OdbcCommand",
]);

const RAW_SQL_METHODS = new Set(["FromSqlRaw", "ExecuteSqlRaw", "ExecuteSqlRawAsync", "SqlQueryRaw"]);

const DAPPER_METHODS = new Set([
  "Query",
  "QueryAsync",
  "QueryFirst",
  "QueryFirstAsync",
  "QueryFirstOrDefault",
  "QueryFirstOrDefaultAsync",
  "QuerySingle",
  "QuerySingleAsync",
  "QuerySingleOrDefault",
  "QuerySingleOrDefaultAsync",
  "QueryMultiple",
  "QueryMultipleAsync",
  "Execute",
  "ExecuteAsync",
  "ExecuteScalar",
  "ExecuteScalarAsync",
  "ExecuteReader",
  "ExecuteReaderAsync",
]);

/** The SQL text a method of a database library is called with. */
function sqlOfCall(call: Node): Node | undefined {
  const { name } = invocation(call);
  const [first] = args(call);

  if (!name || !first) {
    return undefined;
  }

  const takesSql = RAW_SQL_METHODS.has(name) || (DAPPER_METHODS.has(name) && SQL_START.test(leadingText(first)));

  return takesSql ? first : undefined;
}

/** The SQL text argument when `node` passes SQL to a database API. */
function sqlText(node: Node): Node | undefined {
  switch (node.type) {
    case "object_creation_expression":
      return COMMAND_TYPES.has(simpleName(node.childForFieldName("type")) ?? "") ? args(node)[0] : undefined;
    case "assignment_expression":
      return memberAssigned(node) === "CommandText" ? (node.childForFieldName("right") ?? undefined) : undefined;
    case "invocation_expression":
      return sqlOfCall(node);
    default:
      return undefined;
  }
}

const SQL_REFERENCES = [REF.ca2100, REF.efSqlQueries, REF.owaspSqli, REF.cwe89];

export const noSqlInjection: Rule = {
  definition: {
    id: "csharp:no-sql-injection",
    equivalents: { dotnet: ["CA3001"] },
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
    compliantExample:
      'var cmd = new SqlCommand("SELECT * FROM Users WHERE Name = @name", connection);\ncmd.Parameters.AddWithValue("@name", name);',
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
    equivalents: { dotnet: ["CA2100"] },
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
    noncompliantExample: 'await admin.ExecuteAsync($"DROP DATABASE IF EXISTS \\"{tenant.DatabaseName}\\"");',
    compliantExample:
      'var name = TenantNames.Validate(tenant.DatabaseName);\n// qualis-ignore-next-line csharp:dynamic-sql-review -- name is validated against an allow-list pattern\nawait admin.ExecuteAsync($"DROP DATABASE IF EXISTS \\"{name}\\"");',
    references: SQL_REFERENCES,
  },
  visit(node, ctx) {
    const sql = sqlText(node);

    if (sql && classifySql(sql, ctx.constants) === "structure") {
      ctx.report(
        sql,
        "Review this dynamic SQL: make sure the inserted identifiers or fragments cannot be influenced by users.",
      );
    }
  },
};
